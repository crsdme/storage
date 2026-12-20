import {
  createPublicKey,
  generateKeyPairSync,
  sign,
  createHash,
} from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, dirname } from "node:path";

const privateFile = join(homedir(), ".storage-build", "update.pem");
const publicFile = new URL("./update-public.pem", import.meta.url);
const encode = (key) => key.export({ type: "spki", format: "pem" });

if (process.argv[2] === "--init") {
  await mkdir(dirname(privateFile), { recursive: true, mode: 0o700 });
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  await writeFile(
    privateFile,
    privateKey.export({ type: "pkcs8", format: "pem" }),
    { flag: "wx", mode: 0o600 },
  );
  await writeFile(publicFile, encode(publicKey), { flag: "wx" });
}

export async function signUpdate(exe, version) {
  const key = await readFile(privateFile);
  if (
    encode(createPublicKey(key)).trim() !==
    (await readFile(publicFile, "utf8")).replaceAll("\r", "").trim()
  )
    throw Error("Wrong update signing key");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(exe)) hash.update(chunk);
  const payload = JSON.stringify({ version, sha256: hash.digest("hex") });
  const signature = sign(null, Buffer.from(payload), key).toString("base64");
  await writeFile(
    join(dirname(exe), "storage-update.json"),
    JSON.stringify({ payload, signature }),
  );
}
