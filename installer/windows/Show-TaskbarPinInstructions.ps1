Add-Type -AssemblyName System.Windows.Forms

$message = @'
1. Open Start and search for Start LiveTranslate.
2. Right-click the Start LiveTranslate result and choose Pin to taskbar.

If Windows does not offer that option, it may be unavailable for this launcher or disabled by your Windows settings.
'@

[void][Windows.Forms.MessageBox]::Show($message, 'Pin LiveTranslate to the taskbar')
