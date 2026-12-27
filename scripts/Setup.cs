using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Storage Setup")]
internal static class Setup
{
    const string marker = ".storage-installed";
    const string regSubKey = @"Software\Storage";

    static string T(string en, string ru)
    {
        return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "ru" ? ru : en;
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool first;
        using (var guard = new Mutex(true, @"Local\Storage.Desktop.Setup", out first))
        {
            if (!first)
            {
                if (args.Length == 0) MessageBox.Show(T("Setup is already running.", "Установщик уже запущен."), "Storage");
                return 2;
            }
            try { return Run(args); }
            finally { guard.ReleaseMutex(); }
        }
    }

    static string DefaultInstallDir()
    {
        try
        {
            using (var key = Registry.CurrentUser.OpenSubKey(regSubKey))
            {
                string saved = key != null ? key.GetValue("InstallDir") as string : null;
                if (!string.IsNullOrEmpty(saved) && Path.IsPathRooted(saved)) return saved;
            }
        }
        catch { }
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Storage");
    }

    static void SaveInstallDir(string dir)
    {
        try
        {
            using (var key = Registry.CurrentUser.CreateSubKey(regSubKey))
            {
                if (key != null) key.SetValue("InstallDir", dir, RegistryValueKind.String);
            }
        }
        catch { }
    }

    static int Run(string[] args)
    {
        bool rollback = args.Length == 1 && args[0] == "--test-rollback";
        bool testUpdate = args.Length == 1 && args[0] == "--test-update";
        bool autoUpdate = args.Length >= 1 && args[0] == "--update";
        string explicitTarget = null;
        if (autoUpdate)
        {
            if (args.Length == 3 && args[1] == "--target" && !string.IsNullOrWhiteSpace(args[2]) && Path.IsPathRooted(args[2]))
                explicitTarget = Path.GetFullPath(args[2]);
            else if (args.Length != 1)
                return 2;
        }
        bool test = rollback || testUpdate || (args.Length == 1 && args[0] == "--test");
        if (args.Length != 0 && !test && !autoUpdate) return 2;

        string programs = test ? Environment.CurrentDirectory :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs");
        string menu = test ? programs : Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        string desktop = test ? null : Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        string target = test ? Path.Combine(programs, "Storage") : (explicitTarget ?? DefaultInstallDir());
        bool createDesktopLink = !test && desktop != null && File.Exists(Path.Combine(desktop, "Storage.lnk"));

        if (!test && !autoUpdate)
        {
            Application.EnableVisualStyles();
            string chosenDir = target;
            bool wantDesktop = File.Exists(Path.Combine(desktop, "Storage.lnk")) || !Directory.Exists(target);
            TextBox pathBox;
            CheckBox desktopBox;
            using (var dialog = InstallDialog(chosenDir, wantDesktop, out pathBox, out desktopBox))
            {
                var action = dialog.ShowDialog();
                if (action == DialogResult.Cancel) return 0;
                rollback = action == DialogResult.No;
                string raw = (pathBox.Text ?? "").Trim();
                if (string.IsNullOrEmpty(raw) || !Path.IsPathRooted(raw))
                {
                    MessageBox.Show(T("Choose a valid installation folder.", "Выберите корректную папку для установки."), "Storage");
                    return 1;
                }
                target = Path.GetFullPath(raw);
                createDesktopLink = desktopBox.Checked;
            }
        }

        try
        {
            if (rollback)
            {
                Rollback(target);
                if (!test) MessageBox.Show(T("Previous build restored. Open Storage from Start.",
                    "Предыдущая сборка восстановлена. Откройте Storage через меню «Пуск»."), "Storage");
                return 0;
            }
            int waitMs = autoUpdate ? 15000 : testUpdate ? 5000 : 0;
            string desktopLink = createDesktopLink && desktop != null ? Path.Combine(desktop, "Storage.lnk") : null;
            if (test) Install(target, menu, null, waitMs);
            else ShowProgress(target, menu, desktopLink, autoUpdate, waitMs);
            if (!test) SaveInstallDir(target);
            try
            {
                RegisterCli(Path.Combine(target, "bin"), test);
            }
            catch (Exception error)
            {
                if (test) throw;
                MessageBox.Show(T("Storage installed. Could not update PATH. ", "Storage установлен. Не удалось обновить PATH. ") + error.Message, "Storage");
                return 1;
            }
            if (autoUpdate)
            {
                Process.Start(new ProcessStartInfo(Path.Combine(target, "Storage.exe")) {
                    WorkingDirectory = target,
                    UseShellExecute = true
                });
                return 0;
            }
            if (!test) MessageBox.Show(T("Open Storage from Start. Restart your terminal to use storage.",
                "Откройте Storage через меню «Пуск». Перезапустите терминал для команды storage."), "Storage");
            return 0;
        }
        catch (Exception error)
        {
            if (test) File.WriteAllText(Path.Combine(programs, "setup-error.txt"), error.ToString());
            else MessageBox.Show(T("Installation failed. ", "Ошибка установки. ") + error.Message, "Storage");
            return 1;
        }
    }

    static Form InstallDialog(string initialTarget, bool initialDesktop, out TextBox pathBox, out CheckBox desktopBox)
    {
        var window = new Form {
            Font = System.Drawing.SystemFonts.MessageBoxFont,
            Text = T("Storage Setup", "Установка Storage"),
            StartPosition = FormStartPosition.CenterScreen,
            FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false,
            MinimizeBox = false,
            AutoSize = true,
            AutoSizeMode = AutoSizeMode.GrowAndShrink
        };
        var layout = new FlowLayoutPanel {
            FlowDirection = FlowDirection.TopDown,
            WrapContents = false,
            AutoSize = true,
            Padding = new Padding(14)
        };
        layout.Controls.Add(new Label {
            AutoSize = true,
            Margin = new Padding(2, 2, 2, 8),
            Text = T(
                "Quit Storage from the tray first.\nYour library data stays safe in AppData.",
                "Сначала выйдите из Storage через трей.\nДанные библиотеки сохранятся без изменений.")
        });
        layout.Controls.Add(new Label {
            AutoSize = true,
            Margin = new Padding(2, 4, 2, 2),
            Text = T("Installation folder:", "Папка установки:")
        });
        var row = new FlowLayoutPanel {
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = false,
            AutoSize = true,
            Margin = new Padding(0, 0, 0, 8)
        };
        var box = new TextBox { Width = 300, Text = initialTarget, Margin = new Padding(2, 3, 6, 2) };
        var browse = new Button { Text = T("Browse…", "Обзор…"), Width = 84, Height = 25 };
        browse.Click += delegate {
            using (var picker = new FolderBrowserDialog {
                Description = T("Select installation folder for Storage", "Выберите папку для установки Storage"),
                SelectedPath = Directory.Exists(box.Text) ? box.Text : Path.GetDirectoryName(box.Text)
            })
            {
                if (picker.ShowDialog(window) == DialogResult.OK && !string.IsNullOrEmpty(picker.SelectedPath))
                {
                    string picked = picker.SelectedPath;
                    if (!File.Exists(Path.Combine(picked, marker)) &&
                        !string.Equals(Path.GetFileName(picked.TrimEnd('\\', '/')), "Storage", StringComparison.OrdinalIgnoreCase))
                        picked = Path.Combine(picked, "Storage");
                    box.Text = picked;
                }
            }
        };
        row.Controls.Add(box);
        row.Controls.Add(browse);
        layout.Controls.Add(row);

        var desktopCheck = new CheckBox {
            AutoSize = true,
            Checked = initialDesktop,
            Margin = new Padding(2, 2, 2, 10),
            Text = T("Create Desktop shortcut", "Создать ярлык на рабочем столе")
        };
        layout.Controls.Add(desktopCheck);

        var buttons = new FlowLayoutPanel {
            FlowDirection = FlowDirection.LeftToRight,
            WrapContents = false,
            AutoSize = true,
            Margin = new Padding(0, 4, 0, 0)
        };
        var installBtn = new Button {
            Width = 140, Height = 32, DialogResult = DialogResult.Yes,
            Text = T("Install", "Установить")
        };
        buttons.Controls.Add(installBtn);
        window.AcceptButton = installBtn;

        if (Directory.Exists(initialTarget + ".previous"))
        {
            var rollbackBtn = new Button {
                Width = 170, Height = 32, DialogResult = DialogResult.No,
                Text = T("Restore previous", "Вернуть прошлую")
            };
            buttons.Controls.Add(rollbackBtn);
        }
        var cancelBtn = new Button {
            Width = 90, Height = 32, DialogResult = DialogResult.Cancel,
            Text = T("Cancel", "Отмена")
        };
        buttons.Controls.Add(cancelBtn);
        window.CancelButton = cancelBtn;

        layout.Controls.Add(buttons);
        window.Controls.Add(layout);
        pathBox = box;
        desktopBox = desktopCheck;
        return window;
    }

    static void RequireInstallation(string path)
    {
        string stamp = Path.Combine(path, marker);
        string exe = Path.Combine(path, "Storage.exe");
        if (!File.Exists(stamp) || File.ReadAllText(stamp) != "Storage" || !File.Exists(exe) ||
            (File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new IOException(T("Not a managed installation: ", "Нет установленной сборки Storage в папке ") + path);
        using (File.Open(exe, FileMode.Open, FileAccess.Read, FileShare.None)) { }
    }

    static void Rollback(string target)
    {
        string previous = target + ".previous";
        RequireInstallation(target);
        RequireInstallation(previous);
        string temp = target + "-" + Guid.NewGuid().ToString("N");
        Directory.Move(target, temp);
        try
        {
            Directory.Move(previous, target);
            try { Directory.Move(temp, previous); }
            catch { Directory.Move(target, previous); throw; }
        }
        catch { Directory.Move(temp, target); throw; }
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr wParam,
        string value, uint flags, uint timeout, out IntPtr result);

    static string AppendBin(string path, string bin)
    {
        foreach (string entry in path.Split(';'))
        {
            string expanded = Environment.ExpandEnvironmentVariables(entry.Trim().Trim('"'));
            if (String.Equals(expanded.Replace('/', '\\').TrimEnd('\\'), bin, StringComparison.OrdinalIgnoreCase))
                return path;
        }
        return path + (path.Length == 0 || path.EndsWith(";") ? "" : ";") + bin;
    }

    static void RegisterCli(string bin, bool test)
    {
        if (test)
        {
            const string file = "user-path.txt";
            File.WriteAllText(file, AppendBin(File.Exists(file) ? File.ReadAllText(file) : "", bin));
            return;
        }
        using (var key = Registry.CurrentUser.CreateSubKey("Environment"))
        {
            object raw = key.GetValue("Path", null, RegistryValueOptions.DoNotExpandEnvironmentNames);
            var kind = raw == null ? RegistryValueKind.ExpandString : key.GetValueKind("Path");
            if (kind != RegistryValueKind.String && kind != RegistryValueKind.ExpandString)
                throw new IOException(T("Unexpected PATH type.", "Неожиданный тип PATH."));
            string path = (string)raw ?? "";
            string updated = AppendBin(path, bin);
            if (updated == path) return;
            key.SetValue("Path", updated, kind);
        }
        IntPtr result;
        // Notify Explorer of the updated user environment (WM_SETTINGCHANGE).
        SendMessageTimeout(new IntPtr(0xffff), 0x001a, IntPtr.Zero, "Environment", 2, 2000, out result);
    }

    static void WaitForUnlock(string exe, int timeoutMs)
    {
        if (timeoutMs <= 0 || !File.Exists(exe)) return;
        var watch = Stopwatch.StartNew();
        while (true)
        {
            try
            {
                using (File.Open(exe, FileMode.Open, FileAccess.Read, FileShare.None)) { return; }
            }
            catch (Exception error)
            {
                if (!(error is IOException) && !(error is UnauthorizedAccessException)) throw;
                if (watch.ElapsedMilliseconds >= timeoutMs)
                    throw new IOException(T(
                        "Storage is still running. Quit it from the tray and try again.",
                        "Storage всё ещё запущен. Выйдите из него через трей и повторите попытку."), error);
                Thread.Sleep(200);
            }
        }
    }

    static void WriteShortcut(string linkPath, string targetDir)
    {
        string folder = Path.GetDirectoryName(linkPath);
        string tempLink = Path.Combine(folder, Guid.NewGuid().ToString("N") + ".lnk");
        try
        {
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic shortcut = shell.CreateShortcut(tempLink);
            shortcut.TargetPath = Path.Combine(targetDir, "Storage.exe");
            shortcut.WorkingDirectory = targetDir;
            shortcut.IconLocation = Path.Combine(targetDir, "Storage.exe") + ",0";
            shortcut.Save();
            if (File.Exists(linkPath)) File.Replace(tempLink, linkPath, null);
            else File.Move(tempLink, linkPath);
        }
        finally
        {
            if (File.Exists(tempLink)) File.Delete(tempLink);
        }
    }

    static void ShowProgress(string target, string menu, string desktopLink, bool updating, int waitMs)
    {
        Application.EnableVisualStyles();
        using (var window = new Form {
            Text = updating ? T("Updating Storage…", "Обновление Storage…") : T("Installing Storage…", "Установка Storage…"),
            StartPosition = FormStartPosition.CenterScreen, ControlBox = false,
            FormBorderStyle = FormBorderStyle.FixedDialog, Width = 320, Height = 68
        })
        {
            window.Controls.Add(new ProgressBar { Dock = DockStyle.Fill, Style = ProgressBarStyle.Marquee });
            Exception failure = null;
            window.Shown += async delegate {
                try { await System.Threading.Tasks.Task.Run(() => Install(target, menu, desktopLink, waitMs)); }
                catch (Exception error) { failure = error; }
                finally { window.Close(); }
            };
            window.ShowDialog();
            if (failure != null) throw failure;
        }
    }

    static void Install(string target, string menu, string desktopLink, int waitMs)
    {
        string parentDir = Path.GetDirectoryName(target);
        if (string.IsNullOrEmpty(parentDir))
            throw new IOException(T("Invalid installation folder.", "Некорректная папка установки."));
        Directory.CreateDirectory(parentDir);

        bool update = Directory.Exists(target);
        string previous = target + ".previous";
        if (update)
        {
            WaitForUnlock(Path.Combine(target, "Storage.exe"), waitMs);
            RequireInstallation(target);
        }
        if (Directory.Exists(previous)) RequireInstallation(previous);

        string staging = target + "-" + Guid.NewGuid().ToString("N");
        string next = Path.Combine(staging, "Storage");
        string old = staging + "-previous";
        string link = Path.Combine(menu, "Storage.lnk");
        Directory.CreateDirectory(staging);
        try
        {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip"))
            using (var zip = new ZipArchive(stream))
                zip.ExtractToDirectory(staging);
            File.WriteAllText(Path.Combine(next, marker), "Storage");
            if (update) RequireInstallation(target);
            if (update && Directory.Exists(previous)) Directory.Move(previous, old);
            try
            {
                if (update) Directory.Move(target, previous);
                Directory.Move(next, target);
                WriteShortcut(link, target);
                if (!string.IsNullOrEmpty(desktopLink)) WriteShortcut(desktopLink, target);
            }
            catch
            {
                if (!Directory.Exists(next)) Directory.Move(target, next);
                if (update && !Directory.Exists(target)) Directory.Move(previous, target);
                if (Directory.Exists(old)) Directory.Move(old, previous);
                throw;
            }
            if (Directory.Exists(old)) Cleanup(old);
        }
        finally
        {
            Cleanup(staging);
        }
    }

    static void Cleanup(string path)
    {
        try { Directory.Delete(path, true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
