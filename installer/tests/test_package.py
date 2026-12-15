import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

class PackageTest(unittest.TestCase):
    def test_package_contains_app_and_scripts_but_no_local_state(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'installer.zip'
            subprocess.run(['python3', str(ROOT / 'installer/build_package.py'), str(output)], check=True)
            with zipfile.ZipFile(output) as package:
                names = package.namelist()
                for name in ('LiveTranslate/Install.cmd', 'LiveTranslate/installer/linux/install.sh',
                             'LiveTranslate/installer/windows/Setup-Window.ps1',
                             'LiveTranslate/installer/windows/LiveTranslate.iss',
                             'LiveTranslate/installer/windows/Add-DesktopShortcut.ps1',
                             'LiveTranslate/installer/windows/LicenseAgreement.txt',
                             'LiveTranslate/installer/windows/Protect-AdminInput.ps1',
                             'LiveTranslate/installer/windows/Install-WebView2.ps1',
                             'LiveTranslate/installer/windows/Start-LiveTranslate.ps1',
                             'LiveTranslate/installer/windows/Desktop-Network.ps1',
                             'LiveTranslate/app/scripts/set-network-profile.ts',
                             'LiveTranslate/installer/linux/desktop-start.sh',
                             'LiveTranslate/installer/linux/desktop-admin.sh',
                             'LiveTranslate/app/scripts/provision-first-admin.ts',
                             'LiveTranslate/installer/linux/desktop-stop.sh',
                             'LiveTranslate/app/prisma/schema.prisma',
                             'LiveTranslate/app/prisma/migrations/20261208000000_user_roles/migration.sql',
                             'LiveTranslate/ai-services/omnivoice/audio/Default/en_f1.wav',
                             'LiveTranslate/ai-services/omnivoice/vendor/omnivoice/omnivoice/models/omnivoice.py'):
                    self.assertIn(name, names)
                for name in names:
                    parts = Path(name).parts
                    self.assertFalse(any(part in {'.venv', 'node_modules', '.git', 'logs', 'generated', 'certificates'} for part in parts), name)
                    self.assertFalse(any(part == '.env' or part.startswith('.env.') for part in parts), name)
                    self.assertFalse(name.startswith('LiveTranslate/ai-services/translation-hymt/models/'), name)
                    self.assertFalse(name.endswith(('.safetensors', '.pyc', '.log')), name)

if __name__ == '__main__':
    unittest.main()
