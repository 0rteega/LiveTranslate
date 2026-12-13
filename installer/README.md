# LiveTranslate Windows installer (initial version)

This package provisions a dedicated Ubuntu 24.04 WSL 2 distribution named `LiveTranslate`. It does not import, use, or alter an existing Ubuntu distribution. The app, Speech, Hy-MT2, OmniVoice and PostgreSQL run inside that distribution. A Windows Start menu shortcut starts the services and opens the operator interface in a desktop window.

## Windows setup executable

[LiveTranslate-Setup.exe](../LiveTranslate-Setup.exe) uses a standard Windows wizard. Accept the license agreement, configure the LAN address and initial administrator, review the installation, then watch provisioning progress. The Finish page can launch the desktop app. On upgrades, leave the administrator fields blank. Close LiveTranslate before upgrading.

To build the executable, install [Inno Setup 7](https://jrsoftware.org/inno-setup/downloads) on Windows. First run `python3 installer/build_package.py` from your WSL checkout to refresh the ZIP. Then run the builder directly from **Windows PowerShell**:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "\\wsl.localhost\<Adjust the WSL distribution and checkout path for your machine>\livetranslate\installer\windows\Build-Setup.ps1"
```

Adjust the WSL distribution and checkout path for your machine. The builder uses the per-user Inno Setup location by default. Pass `-Compiler` if yours is installed elsewhere. It builds from a Windows temporary directory and puts `LiveTranslate-Setup.exe` in Downloads only after compilation succeeds. You can override this with `-OutputDirectory`. The current build is unsigned. The executable contains the same filtered source as the ZIP. Both download WSL dependencies and models during setup. Windows uninstall removes the wizard’s installed files and shortcut. The dedicated WSL distribution and its database remain available.

## Requirements

- 64-bit x64 Windows with WSL 2 support, virtualization enabled and internet access.
- The installer attempts CUDA setup when WSL detects an NVIDIA GPU and uses CPU dependencies otherwise. The bundled FlashInfer profile requires compute capability **12.0** on the first device. Each service falls back to CPU if its CUDA initialization fails.
- Enough free disk space for the WSL distribution, Python/Node dependencies, model downloads, database and future session data. The download is several gigabytes. The FlashInfer profile also installs the CUDA toolkit.
- A network connection to Ubuntu, Node.js, PyTorch, npm, PyPI and Hugging Face during installation. The GPU profile also needs NVIDIA and FlashInfer package sources. Model licensing and access requirements apply.

## Install from the ZIP

1. Extract the entire ZIP to a normal Windows folder and double-click `Install.cmd` to open the setup window. Do not run it directly inside the ZIP.
2. If WSL 2 is not ready, the installer requests Windows administrator permission to install WSL. Restart Windows if requested, then run `Install.cmd` again. You can also follow [Microsoft's WSL installation instructions](https://learn.microsoft.com/windows/wsl/install) first.
3. The installer downloads an Ubuntu image and checks its SHA-256 against the pinned value from Ubuntu's release manifest, creates the dedicated distribution, installs its dependencies and downloads models. Failures are printed in the installer window. Fix the issue and run `Install.cmd` again; existing database and credentials are kept.
4. Choose **Open LiveTranslate** in Setup or **Start LiveTranslate** from the Windows Start menu. Startup can take several minutes while the models load. Enter the first administrator’s name, email and password in Setup alongside the optional LAN address. Existing administrators are preserved. If the administrator fields were left blank on a fresh install, use the code shown at the bottom of the desktop window on the app’s `/setup` page. The code is also in the app log in the WSL user's `~/.local/state/livetranslate/` directory, which is accessible only to that user inside the distribution.

When you enter a LAN address, setup asks for Windows administrator permission to forward TCP port 3000 to LiveTranslate in WSL. The firewall rule permits devices on that adapter's IPv4 subnet. Leave the address blank for local-only setup. If the WSL address changes, the desktop launcher asks for permission to refresh the forward. The local HTTPS certificate is self-signed. The desktop window accepts it for its own app address. Listener devices still need to trust the certificate.

## Database and data

Installation starts PostgreSQL inside the dedicated distribution, generates a unique database password and authentication secret, creates the `livetranslate_app` database and user, and applies Prisma migrations. Credentials and generated app configuration are retained across installer retries. The installer does not create default login accounts; the first administrator is created through setup.

Session records, models, audio, configuration and logs are stored in the dedicated distribution. Stopping the application does not delete data. **Do not unregister the `LiveTranslate` WSL distribution unless you intend to delete all of its data.** Back it up before reinstalling or removing it.

Close the desktop window to stop the app, all AI services, and PostgreSQL in the dedicated WSL distribution. Attendees will disconnect. If you need to stop the app and AI processes manually, run `Stop-LiveTranslate.cmd` in `%LOCALAPPDATA%\LiveTranslate\launcher` which leaves PostgreSQL running. Service logs are stored in `~/.local/state/livetranslate/` inside the distribution.

## Build the ZIP from source

From the repository root, run `python3 installer/build_package.py`. The ZIP is written to `dist/LiveTranslate-Windows.zip`. It packages the current source, not local `.env` files, virtual environments, `node_modules`, downloaded model files, generated audio, session logs or certificates. Model downloads happen during installation.

## Status

This is an initial installer implementation. Test the complete install on a clean Windows 11 machine with the supported GPU before distributing it or relying on it for an event. In particular, verify WSL installation and restart, CUDA/FlashInfer wheels, model downloads, first-run setup, GPU inference, session cleanup, restart, and listener connectivity.
