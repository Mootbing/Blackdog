import { execFile } from "node:child_process";
import { access, constants } from "node:fs/promises";

export interface BlenderResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

const BLENDER_BIN = process.env.BLENDER_BIN ?? "blender";

/**
 * Check whether the blender binary is available on the system.
 */
async function isBlenderAvailable(): Promise<boolean> {
  try {
    // Try common paths
    await access("/usr/bin/blender", constants.X_OK);
    return true;
  } catch {
    // Fall through
  }

  return new Promise((resolve) => {
    execFile("which", [BLENDER_BIN], (err) => {
      resolve(!err);
    });
  });
}

/**
 * Execute a Blender Python script in background mode.
 *
 * @param scriptPath  - Absolute path to the .py script
 * @param inputPath   - Path to the input file (model / scan)
 * @param outputDir   - Directory where outputs should be written
 * @param extraArgs   - Additional arguments passed after the `--` separator
 * @param timeoutMs   - Timeout in milliseconds (default 5 min)
 */
export async function runBlenderScript(
  scriptPath: string,
  inputPath: string,
  outputDir: string,
  extraArgs: string[] = [],
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<BlenderResult> {
  const available = await isBlenderAvailable();
  if (!available) {
    console.warn(
      "[blenderRunner] Blender binary not found — skipping script execution:",
      scriptPath,
    );
    return {
      stdout: "",
      stderr: "Blender binary not found, skipping.",
      exitCode: -1,
    };
  }

  const args = [
    "--background",
    "--python",
    scriptPath,
    "--",
    "--input",
    inputPath,
    "--output",
    outputDir,
    ...extraArgs,
  ];

  return new Promise<BlenderResult>((resolve, reject) => {
    execFile(
      BLENDER_BIN,
      args,
      { timeout: timeoutMs, maxBuffer: 50 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error && (error as NodeJS.ErrnoException).killed) {
          reject(
            new Error(
              `Blender script timed out after ${timeoutMs}ms: ${scriptPath}`,
            ),
          );
          return;
        }

        resolve({
          stdout: stdout ?? "",
          stderr: stderr ?? "",
          exitCode: error ? (error as { code?: number }).code ?? 1 : 0,
        });
      },
    );
  });
}
