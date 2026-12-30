/**
 * Host half of @local/dsh-auto-restart.
 *
 * Registers one local HTTP route (POST /api/auto-restart). The Client half's
 * sidebar button posts to it; the handler schedules a one-shot Windows
 * Scheduled Task that, a few seconds later, stops the running DeepSeek Harness
 * installation and starts it again. The executable is read from
 * `process.execPath` at runtime, so the plugin works wherever the app is
 * installed and can be published without a machine-specific path.
 * Task Scheduler is deliberate: a child spawned by ctx.subprocess lives inside
 * DSH's managed process range and would be killed together with DSH before it
 * could relaunch it. An external Windows service survives the app it is
 * restarting.
 *
 * Installed bundles have no `harness` global (that is dynamic-Cordis-only),
 * so Client -> Host is done over the local webServer instead of host.call.
 */
export const name = 'dsh-auto-restart'
export const inject = ['webServer', 'subprocess']

const ROUTE = '/api/auto-restart'

function psQuote(value) {
  return "'" + String(value).replace(/'/g, "''") + "'"
}

function vbsQuote(value) {
  return '"' + String(value).replace(/"/g, '""') + '"'
}

function resolveHostExecutable() {
  // In the Electron desktop host, process.execPath is the exact installed
  // DeepSeek Harness.exe running this plugin (per-user, per-machine, portable).
  const exe = typeof process !== 'undefined' && process.execPath ? process.execPath : ''
  if (process.platform === 'win32' && /\.exe$/i.test(exe)) return exe
  return null
}

function buildRegistrationScript(exe) {
  // The install path may contain non-ASCII characters (e.g. a Chinese
  // username), so the PowerShell payload is UTF-16LE and the VBS file is
  // written as Unicode (UTF-16LE with BOM) rather than ASCII.
  //
  // The task action used to be powershell.exe. Even with -WindowStyle Hidden,
  // Task Scheduler's console survives as a Windows Terminal tab, DSH launched
  // from it inherits that console, the tab stays on screen, and closing it
  // kills DSH. wscript.exe has no console at all, so DSH starts exactly like a
  // double-click in Explorer: no terminal, and no console to close.
  const exeName = exe.split(/[\\/]/).pop()
  const vbsTemplate = [
    'On Error Resume Next',
    'Set sh = CreateObject("WScript.Shell")',
    'exe = __EXE_VBS__',
    'exeName = "__EXENAME__"',
    'taskName = "__TASK__"',
    'WScript.Sleep 1000',
    'Set procs = GetObject("winmgmts:").ExecQuery("Select * from Win32_Process where Name = \'" & exeName & "\'")',
    'For Each p In procs',
    '  If Not IsNull(p.ExecutablePath) Then',
    '    If LCase(p.ExecutablePath) = LCase(exe) Then p.Terminate()',
    '  End If',
    'Next',
    'WScript.Sleep 600',
    'sh.Run """" & exe & """", 1, False',
    'Set service = CreateObject("Schedule.Service")',
    'service.Connect',
    'service.GetFolder("\\").DeleteTask taskName, 0',
    'CreateObject("Scripting.FileSystemObject").DeleteFile WScript.ScriptFullName',
  ]
  const lines = [
    "$ErrorActionPreference = 'Stop'",
    "$taskName = 'DSH-AutoRestart-' + (Get-Random)",
    "$exe = " + psQuote(exe),
    "$vbs = Join-Path $env:TEMP ('dsh-auto-restart-' + $taskName + '.vbs')",
    "$body = @'",
    ...vbsTemplate,
    "'@",
    "$body = $body.Replace('__EXE_VBS__', " + psQuote(vbsQuote(exe)) + ").Replace('__EXENAME__', " + psQuote(exeName) + ").Replace('__TASK__', $taskName)",
    "Set-Content -Path $vbs -Value $body -Encoding Unicode",
    "$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('\"' + $vbs + '\"')",
    "$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddSeconds(4)",
    "Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Force | Out-Null",
    "Write-Output $taskName",
  ]
  return lines.join('\n')
}

function send(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

// PowerShell's -EncodedCommand expects base64 of UTF-16LE bytes, not UTF-8.
// Encode full UTF-16 code units (not just latin-1) so non-ASCII paths work.
function encodeForPowerShell(script) {
  let binary = ''
  for (let i = 0; i < script.length; i++) {
    const code = script.charCodeAt(i) & 0xffff
    binary += String.fromCharCode(code & 0xff, (code >> 8) & 0xff)
  }
  return btoa(binary)
}

export function apply(ctx) {
  const dispose = ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        send(res, 405, { ok: false, error: 'Method Not Allowed' })
        return
      }
      const exe = resolveHostExecutable()
      if (!exe) {
        send(res, 400, { ok: false, error: 'Auto restart requires the Windows desktop app (no Windows executable found for the current host).' })
        return
      }
      try {
        const executable = await ctx.subprocess.resolveExecutable('powershell.exe')
        const script = buildRegistrationScript(exe)
        const encoded = encodeForPowerShell(script)
        const handle = ctx.subprocess.spawn({
          argv: [
            executable,
            '-NoProfile',
            '-WindowStyle', 'Hidden',
            '-EncodedCommand', encoded,
          ],
          cwd: process.env?.TEMP || process.env?.TMP || 'C:\\Windows\\Temp',
          stdio: {
            stdin: 'ignore',
            stdout: { maxBytes: 4096 },
            stderr: { maxBytes: 4096 },
          },
          graceMs: 3000,
        })
        const { exitCode } = await handle.done
        const out = handle.collected.stdout?.readFrom(0)?.text ?? ''
        const err = handle.collected.stderr?.readFrom(0)?.text ?? ''
        if (exitCode !== 0) {
          send(res, 500, { ok: false, error: err.trim() || ('powershell exited ' + exitCode) })
          return
        }
        send(res, 200, { ok: true, task: out.trim() })
      } catch (error) {
        send(res, 500, { ok: false, error: String(error && error.message ? error.message : error) })
      }
    },
  })
  ctx.effect(() => dispose)
}
