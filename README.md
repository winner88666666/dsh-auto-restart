# Auto restart button

A [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) bundle that adds a **Restart** button to the top-right title bar of the Windows desktop app. After confirmation, it closes DeepSeek Harness and reopens the same installation a few seconds later.

## Install

- In DSH: **Plugins → Discover**, search for `@winner88666666/dsh-auto-restart`, and install.
- Or from a terminal: `dsh plugin add @winner88666666/dsh-auto-restart`.
- Local checkout: `dsh plugin add ./path/to/dsh-auto-restart`.

## Usage

1. Click the circular arrow button in the top-right title bar.
2. Confirm in the dialog. All open sessions will be closed, so save your work first.
3. The app closes and reopens automatically in a few seconds; sessions stored on disk remain available.

## How it works

The Host plugin exposes `POST /api/auto-restart` on the local DSH web server. It resolves the running executable from `process.execPath`, then registers a one-shot Windows Scheduled Task. About four seconds later the task stops the processes matching that executable, relaunches it, and deletes the task and its temporary script. Task Scheduler is used because a child process spawned by DSH would be terminated together with the app before it could relaunch it.

## Limitations

- **Windows desktop only** (`os: win32`). On other platforms the endpoint returns HTTP 400.
- Requires permission to create a Windows Scheduled Task and to write a temporary VBScript in `%TEMP%`.
- Restarting closes every running session; unsaved work is lost.

## License

MIT
