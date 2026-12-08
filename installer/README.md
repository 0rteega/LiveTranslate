# LiveTranslate Windows installer (initial version)

This package provisions a dedicated Ubuntu 24.04 WSL 2 distribution named `LiveTranslate`. It does not import, use, or alter an existing Ubuntu distribution. The app, Speech, Hy-MT2, OmniVoice and PostgreSQL run inside that distribution. A Windows Start menu shortcut starts the services and opens the app.

## Requirements

- 64-bit x64 Windows with WSL 2 support, virtualization enabled and internet access.
- An NVIDIA GPU whose first device reports CUDA compute capability **12.0** and a compatible Windows NVIDIA driver. This is the currently tested OmniVoice profile; this installer does not silently disable FlashInfer or CUDA graphs.
- Enough free disk space for the WSL distribution, CUDA toolkit, Python/Node dependencies, model downloads, database and future session data. The download is several gigabytes.
- A network connection to Ubuntu, NVIDIA, Node.js, PyTorch, FlashInfer, npm, PyPI and Hugging Face during installation. Model licensing and access requirements apply.

## Install

1. Extract the entire ZIP to a normal Windows folder and double-click `Install.cmd`. Do not run it directly inside the ZIP.
2. If WSL 2 is not ready, the installer requests Windows administrator permission to install WSL. Restart Windows if requested, then run `Install.cmd` again. You can also follow [Microsoft's WSL installation instructions](https://learn.microsoft.com/windows/wsl/install) first.
3. The installer downloads an Ubuntu image and checks its SHA-256 against Ubuntu's manifest, creates the dedicated distribution, installs its dependencies and downloads models. Failures are printed in the installer window. Fix the issue and run `Install.cmd` again; existing database and credentials are kept.
4. Open **LiveTranslate** from the Windows Start menu. Startup can take several minutes while the models load. On first startup, copy the one-time setup code shown in the launcher and enter it at `https://localhost:3000/setup`. The code is also in the app log in the WSL user's `~/.local/state/livetranslate/` directory, which is accessible only to that user inside the distribution.

The local HTTPS certificate is self-signed. Your browser may show a certificate warning; this first installer does not automatically add a trusted certificate. It has not yet been configured or verified for listener devices on the LAN. Connecting phones requires suitable WSL/Windows firewall and networking settings, a reachable QR-code address, and a certificate trusted by those devices.

## Database and data

Installation starts PostgreSQL inside the dedicated distribution, generates a unique database password and authentication secret, creates the `livetranslate_app` database and user, and applies Prisma migrations. Credentials and generated app configuration are retained across installer retries. The installer does not create default login accounts; the first administrator is created through setup.

Session records, models, audio, configuration and logs are stored in the dedicated distribution. Stopping the application does not delete data. **Do not unregister the `LiveTranslate` WSL distribution unless you intend to delete all of its data.** Back it up before reinstalling or removing it.

Run `Stop-LiveTranslate.cmd` in `%LOCALAPPDATA%\LiveTranslate\launcher` to stop app and AI processes; PostgreSQL is left running. Service logs are stored in `~/.local/state/livetranslate/` inside the distribution.

## Build the ZIP from source

From the repository root, run `python3 installer/build_package.py`. The ZIP is written to `dist/LiveTranslate-Windows.zip`. It packages the current source, not local `.env` files, virtual environments, `node_modules`, downloaded model files, generated audio, session logs or certificates. Model downloads happen during installation.

## Status

This is an initial installer implementation. Test the complete install on a clean Windows 11 machine with the supported GPU before distributing it or relying on it for an event. In particular, verify WSL installation and restart, CUDA/FlashInfer wheels, model downloads, first-run setup, GPU inference, session cleanup, restart, and listener connectivity.
