import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const cwd = process.cwd();
const isWin = process.platform === "win32";
const npxBin = isWin ? "npx.cmd" : "npx";
const npmBin = isWin ? "npm.cmd" : "npm";

function ensureRuntimeEnv() {
  const env = { ...process.env };
  if (!env.DATABASE_URL) {
    console.error("[WOW Boot] DATABASE_URL (PostgreSQL) não configurada. Defina DATABASE_URL no ambiente.");
    process.exit(1);
  }

  // Gera e persiste segredos criptográficos fortes em ambiente de nuvem caso não venham do .env
  if (!env.AUTH_SECRET || !env.PIN_PEPPER) {
    const secretsFile = path.join(cwd, ".wow-runtime-secrets.json");
    let stored = {};
    if (fs.existsSync(secretsFile)) {
      try {
        stored = JSON.parse(fs.readFileSync(secretsFile, "utf8"));
      } catch {
        stored = {};
      }
    }
    if (!stored.AUTH_SECRET) {
      stored.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
    }
    if (!stored.PIN_PEPPER) {
      stored.PIN_PEPPER = crypto.randomBytes(32).toString("hex");
    }
    try {
      fs.writeFileSync(secretsFile, JSON.stringify(stored, null, 2), { mode: 0o600 });
    } catch {
      // fallback em sistemas sem suporte a mode
      fs.writeFileSync(secretsFile, JSON.stringify(stored, null, 2));
    }
    env.AUTH_SECRET = env.AUTH_SECRET || stored.AUTH_SECRET;
    env.PIN_PEPPER = env.PIN_PEPPER || stored.PIN_PEPPER;
  }

  return env;
}

function runSync(cmd, args, env, label) {
  console.log(`[WOW Boot] ${label}...`);
  const res = spawnSync(cmd, args, {
    cwd,
    env,
    stdio: "inherit",
    shell: isWin,
  });
  if (res.status !== 0) {
    console.error(`[WOW Boot] Falha em "${label}" (exit ${res.status})`);
    process.exit(res.status || 1);
  }
}

function computeSourceHash(rootDir) {
  const hash = crypto.createHash("sha256");
  const targets = ["src", "prisma/schema.prisma", "next.config.ts", "package.json"];

  function walk(targetPath) {
    if (!fs.existsSync(targetPath)) return;
    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(targetPath).sort();
      for (const entry of entries) {
        walk(path.join(targetPath, entry));
      }
    } else if (stat.isFile()) {
      hash.update(path.relative(rootDir, targetPath));
      hash.update(fs.readFileSync(targetPath));
    }
  }

  for (const rel of targets) {
    walk(path.join(rootDir, rel));
  }
  return hash.digest("hex").slice(0, 16);
}

function main() {
  const env = ensureRuntimeEnv();
  const port = String(env.PORT || "8080");

  // 1. Garante pasta privada de comprovantes (fora de public/)
  fs.mkdirSync(path.join(cwd, "storage", "comprovantes"), { recursive: true });

  // 2. Gera Prisma Client e sincroniza schema SQLite
  runSync(npxBin, ["prisma", "generate"], env, "Gerando Prisma Client");
  runSync(npxBin, ["prisma", "db", "push", "--skip-generate"], env, "Sincronizando banco de dados");

  // 3. Executa seed idempotente (garante usuários iniciais e dados de exemplo na primeira subida)
  runSync(npmBin, ["run", "db:seed"], env, "Garantindo seed inicial");

  // 4. Garante build completo e atualizado de produção Next.js (BUILD_ID + manifestos + hash do código-fonte)
  const buildIdPath = path.join(cwd, ".next", "BUILD_ID");
  const prerenderManifestPath = path.join(cwd, ".next", "prerender-manifest.json");
  const routesManifestPath = path.join(cwd, ".next", "routes-manifest.json");
  const hashMarkerPath = path.join(cwd, ".next", ".wow-src-hash");
  const currentHash = computeSourceHash(cwd);
  const builtHash = fs.existsSync(hashMarkerPath)
    ? fs.readFileSync(hashMarkerPath, "utf8").trim()
    : "";

  const hasCompleteBuild =
    fs.existsSync(buildIdPath) &&
    fs.existsSync(prerenderManifestPath) &&
    fs.existsSync(routesManifestPath) &&
    builtHash === currentHash;

  if (!hasCompleteBuild) {
    if (fs.existsSync(path.join(cwd, ".next"))) {
      console.log("[WOW Boot] Código atualizado ou build incompleto; recompilando .next...");
      fs.rmSync(path.join(cwd, ".next"), { recursive: true, force: true });
    }
    const buildEnv = {
      ...env,
      NODE_OPTIONS: env.NODE_OPTIONS || "--max-old-space-size=1152",
    };
    runSync(npmBin, ["run", "build"], buildEnv, "Compilando build de produção Next.js");
    fs.writeFileSync(hashMarkerPath, currentHash, "utf8");
  }

  // 5. Inicia servidor Next.js na porta esperada pela Discloud (8080)
  console.log(`[WOW Boot] Iniciando WOW Systems em 0.0.0.0:${port}...`);
  const child = spawn(npxBin, ["next", "start", "-H", "0.0.0.0", "-p", port], {
    cwd,
    env: { ...env, NODE_ENV: "production", PORT: port },
    stdio: "inherit",
    shell: isWin,
  });

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

main();
