import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'raw-print.ps1');
const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass'];

const run = (args, timeout) => new Promise((resolve, reject) => {
  execFile('powershell.exe', [...PS, ...args], { timeout, windowsHide: true }, (err, stdout, stderr) => {
    if (err) reject(new Error((stderr || err.message).trim().split(/\r?\n/)[0]));
    else resolve(stdout);
  });
});

/** Envía bytes RAW a la impresora por nombre (spooler de Windows). El nombre sale de la config, nunca del cliente. */
export async function sendRaw(printerName, bytes) {
  const dir = await mkdtemp(join(tmpdir(), 'pos-print-'));
  const file = join(dir, 'job.bin');
  try {
    await writeFile(file, bytes);
    await run(['-File', SCRIPT, '-Printer', printerName, '-File', file], 15000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const STATE = { 3: 'idle', 4: 'printing', 5: 'warmup' };

/** Estado real de la impresora según Windows. */
export async function printerStatus(printerName) {
  const out = await run(['-Command',
    `Get-CimInstance Win32_Printer -Filter "Name='${printerName}'" | Select-Object Name,WorkOffline,PrinterStatus,DetectedErrorState | ConvertTo-Json -Compress`], 10000);
  if (!out.trim()) return { found: false, ready: false, state: 'not_installed' };
  const p = JSON.parse(out);
  const ready = !p.WorkOffline && [3, 4, 5].includes(p.PrinterStatus) && !(p.DetectedErrorState > 2);
  return {
    found: true, ready, state: p.WorkOffline ? 'offline' : (STATE[p.PrinterStatus] ?? 'error'),
    detail: p.DetectedErrorState > 2 ? `error ${p.DetectedErrorState}` : undefined
  };
}

export async function listPrinters() {
  const out = await run(['-Command', 'Get-Printer | Select-Object Name,DriverName,PortName | ConvertTo-Json -Compress'], 10000);
  const v = out.trim() ? JSON.parse(out) : [];
  return Array.isArray(v) ? v : [v];
}
