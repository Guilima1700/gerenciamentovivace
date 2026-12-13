import { execFileSync } from "node:child_process";
export function localDocker() {
  const host = execFileSync(
    "docker",
    ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
    { encoding: "utf8" },
  ).trim();
  if (
    ![host, process.env.DOCKER_HOST || host].every((x) =>
      /^(unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/.test(x),
    ) ||
    ["COMPOSE_FILE", "COMPOSE_PROJECT_NAME", "COMPOSE_PROFILES"].some(
      (k) => process.env[k],
    ) ||
    ["staging", "production"].includes(process.env.VIVACE_ENV)
  )
    throw new Error("Operação exclusiva do Docker local Vivace.");
}
if (process.argv[2] === "stop") {
  localDocker();
  execFileSync(
    "docker",
    [
      "compose",
      "-f",
      "compose.yaml",
      "-p",
      "vivace-fundacao",
      "--env-file",
      ".local/stack.env",
      "stop",
    ],
    { stdio: "inherit" },
  );
}
