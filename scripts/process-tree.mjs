import { spawn } from 'node:child_process';
import process from 'node:process';

const isWindows = process.platform === 'win32';

const stopProcessTree = ({ pid, signal }) => {
  try {
    if (isWindows) {
      spawn('taskkill', ['/pid', String(pid), '/T', '/F']);
    } else {
      // A negative pid signals the whole process group, not just the child.
      process.kill(-pid, signal);
    }
  } catch {
    // Throws when the tree already exited, which is what we wanted.
  }
};

export const runProcessTree = ({ command, args, cwd, env }) => {
  const child = spawn(command, args, {
    cwd,
    env,
    // The child gets its own process group, letting it be stopped together
    // with its descendants.
    detached: !isWindows,
    shell: isWindows,
    stdio: 'inherit',
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      stopProcessTree({ pid: child.pid, signal });
      setTimeout(
        () => stopProcessTree({ pid: child.pid, signal: 'SIGKILL' }),
        3000
      ).unref();
    });
  }

  child.on('exit', (code) => process.exit(code ?? 0));
};
