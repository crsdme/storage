using System;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Storage Setup")]
internal static class Setup
{
    static string T(string en, string ru)
    {
        return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "ru" ? ru : en;
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool first;
        using (var guard = new System.Threading.Mutex(true, @"Local\Storage.Desktop.Setup", out first))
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

    static int Run(string[] args)
    {
        bool rollback = args.Length == 1 && args[0] == "--test-rollback";
        bool test = rollback || (args.Length == 1 && args[0] == "--test");
        if (args.Length != 0 && !test) return 2;
        string programs = test ? Environment.CurrentDirectory :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs");
        string menu = test ? programs : Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        string target = Path.Combine(programs, "Storage");
        if (!test && Directory.Exists(target + ".previous"))
        {
            Application.EnableVisualStyles();
            using (var choice = UpdateDialog())
            {
                var action = choice.ShowDialog();
                if (action == DialogResult.Cancel) return 0;
                rollback = action == DialogResult.No;
            }
        }
        else if (!test && MessageBox.Show(T(
            "Quit Storage from the tray first. Install for this user, add a Start menu shortcut and add storage to your PATH?",
            "Сначала выйдите из Storage через трей. Установить для текущего пользователя, добавить ярлык в меню «Пуск» и команду storage в PATH?")
            + "\n\n" + target, "Storage", MessageBoxButtons.OKCancel) != DialogResult.OK) return 0;
        try
        {
            if (rollback)
            {
                Rollback(target);
                if (!test) MessageBox.Show(T("Previous build restored. Open Storage from Start.",
                    "Предыдущая сборка восстановлена. Откройте Storage через меню «Пуск»."), "Storage");
                return 0;
            }
            if (test) Install(target, menu);
            else ShowProgress(target, menu);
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

    static Form UpdateDialog()
    {
        var window = new Form {
            Font = System.Drawing.SystemFonts.MessageBoxFont,
            Text = "Storage", StartPosition = FormStartPosition.CenterScreen,
            FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false,
            AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink
        };
        var layout = new FlowLayoutPanel {
            FlowDirection = FlowDirection.TopDown, WrapContents = false,
            AutoSize = true, Padding = new Padding(14)
        };
        layout.Controls.Add(new Label { AutoSize = true, Margin = new Padding(4,4,4,12), Text = T(
            "Quit Storage from the tray and disconnect MCP.\nChanging the app does not restore library data.",
            "Выйдите из Storage через трей и отключите MCP.\nВерсия программы изменится, данные останутся.") });
        foreach (var action in new[] { DialogResult.Yes, DialogResult.No, DialogResult.Cancel })
        {
            var button = new Button {
                AutoSize = true, Width = 320, Height = 34, DialogResult = action,
                Text = action == DialogResult.Yes ? T("Install this build", "Установить эту сборку") :
                    action == DialogResult.No ? T("Restore previous build", "Вернуть предыдущую сборку") : T("Cancel", "Отмена")
            };
            layout.Controls.Add(button);
            if (action == DialogResult.Cancel) window.CancelButton = button;
        }
        window.Controls.Add(layout);
        return window;
    }

    const string marker = ".storage-installed";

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

    static void ShowProgress(string target, string menu)
    {
        Application.EnableVisualStyles();
        using (var window = new Form {
            Text = T("Installing Storage…", "Установка Storage…"),
            StartPosition = FormStartPosition.CenterScreen, ControlBox = false,
            FormBorderStyle = FormBorderStyle.FixedDialog, Width = 320, Height = 68
        })
        {
            window.Controls.Add(new ProgressBar { Dock = DockStyle.Fill, Style = ProgressBarStyle.Marquee });
            Exception failure = null;
            window.Shown += async delegate {
                try { await System.Threading.Tasks.Task.Run(() => Install(target, menu)); }
                catch (Exception error) { failure = error; }
                finally { window.Close(); }
            };
            window.ShowDialog();
            if (failure != null) throw failure;
        }
    }

    static void Install(string target, string menu)
    {
        bool update = Directory.Exists(target);
        string previous = target + ".previous";
        if (update) RequireInstallation(target);
        if (Directory.Exists(previous)) RequireInstallation(previous);

        string staging = target + "-" + Guid.NewGuid().ToString("N");
        string next = Path.Combine(staging, "Storage");
        string old = staging + "-previous";
        string link = Path.Combine(menu, "Storage.lnk");
        string tempLink = Path.Combine(menu, Guid.NewGuid().ToString("N") + ".lnk");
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
                dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                dynamic shortcut = shell.CreateShortcut(tempLink);
                shortcut.TargetPath = Path.Combine(target, "Storage.exe");
                shortcut.WorkingDirectory = target;
                shortcut.Save();
                if (File.Exists(link)) File.Replace(tempLink, link, null);
                else File.Move(tempLink, link);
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
            if (File.Exists(tempLink)) File.Delete(tempLink);
        }
    }

    static void Cleanup(string path)
    {
        try { Directory.Delete(path, true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
