import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { isLanAddress, networkCertificateDirectory, networkProfilePath } from "./network-settings";

const run = promisify(execFile);

export async function saveNetworkProfile(address: string) {
  if (!isLanAddress(address)) throw new Error("Enter the host computer’s local IPv4 address.");

  const id = randomBytes(16).toString("hex");
  const directory = networkCertificateDirectory(id);
  const temporaryProfile = join(directory, "profile.json");

  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await run("openssl", [
      "req", "-x509", "-newkey", "rsa:3072", "-sha256", "-nodes", "-days", "825",
      "-keyout", join(directory, "key.pem"), "-out", join(directory, "cert.pem"),
      "-subj", "/CN=localhost", "-addext", `subjectAltName=DNS:localhost,IP:127.0.0.1,IP:${address}`,
    ], { timeout: 15_000 });
    await writeFile(temporaryProfile, JSON.stringify({ address, id }) + "\n", { mode: 0o600 });
    await rename(temporaryProfile, networkProfilePath);
    return { address, id };
  } catch (error) {
    await rm(directory, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}
