using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Drawing;
using System.Drawing.Drawing2D;
using Microsoft.Win32;
using Windows.Media.Control;

namespace Paraline.AudioBridge;

internal static class Program
{
    // Target cadence for "level" messages (matches 60 FPS themes).
    private const double FrameIntervalMs = 1000.0 / 60.0;
    private static readonly object ConsoleLock = new();
    private static volatile bool _exitRequested;
    private static int _wallpaperScanInFlight;

    internal static void RequestExit()
    {
        _exitRequested = true;
    }

    internal static void WriteStdoutLine(string line)
    {
        lock (ConsoleLock)
        {
            Console.WriteLine(line);
        }
    }

    // Without this, Windows sleeps in ~15.6 ms ticks, so Thread.Sleep(16) would
    // really wait ~31 ms. On Windows 10 2004+ this only affects this process.
    [DllImport("winmm.dll")]
    private static extern uint timeBeginPeriod(uint period);

    [DllImport("winmm.dll")]
    private static extern uint timeEndPeriod(uint period);

    [STAThread]
    private static void Main(string[] args)
    {
        if (args.Contains("--self-test-bands"))
        {
            BandAnalyzer.RunSelfTest();
            return;
        }

        WasapiLoopbackCapture? capture = null;
        DateTime lastWallpaperCheck = DateTime.MinValue;
        bool wasWallpaperPollingEnabled = false;
        bool timerPeriodSet = false;

        try
        {
            timeBeginPeriod(1);
            timerPeriodSet = true;
        }
        catch
        {
            // winmm unavailable: pacing still works, just with coarser sleeps.
        }

        var clock = Stopwatch.StartNew();
        double nextFrameMs = 0;

        WallpaperPollingControl.StartReading();
        MediaSessionTracker.Start();
        WindowZOrderHelper.Start();

        try
        {
            while (!_exitRequested)
            {
                try
                {
                    if (capture == null)
                    {
                        capture = new WasapiLoopbackCapture();
                    }
                    else if (capture.HasDefaultDeviceChanged())
                    {
                        try
                        {
                            capture.Dispose();
                        }
                        catch
                        {
                            // Ignore disposal errors when previous endpoint was invalidated.
                        }
                        capture = null;
                        capture = new WasapiLoopbackCapture();
                    }

                    var level = capture.ReadLevel();

                    // "type" and "value" keep their original meaning; band fields are additive.
                    var payload = JsonSerializer.Serialize(new
                    {
                        type = "level",
                        value = level.Value,
                        bass = Math.Round(level.Bass, 5),
                        mids = Math.Round(level.Mids, 5),
                        highs = Math.Round(level.Highs, 5)
                    });

                    WriteStdoutLine(payload);

                    bool wallpaperPollingEnabled = WallpaperPollingControl.Enabled;
                    if (!wallpaperPollingEnabled)
                    {
                        lastWallpaperCheck = DateTime.MinValue;
                    }
                    // Check immediately when enabled, then every 5 seconds off the audio thread.
                    else if (!wasWallpaperPollingEnabled || (DateTime.Now - lastWallpaperCheck).TotalSeconds >= 5)
                    {
                        if (Interlocked.CompareExchange(ref _wallpaperScanInFlight, 1, 0) == 0)
                        {
                            lastWallpaperCheck = DateTime.Now;
                            _ = Task.Run(() =>
                            {
                                try
                                {
                                    var colors = WallpaperColorExtractor.GetWallpaperColors();
                                    if (colors != null && WallpaperPollingControl.Enabled)
                                    {
                                        var colorsPayload = JsonSerializer.Serialize(new
                                        {
                                            type = "colors",
                                            value = colors
                                        });
                                        WriteStdoutLine(colorsPayload);
                                    }
                                }
                                finally
                                {
                                    Volatile.Write(ref _wallpaperScanInFlight, 0);
                                }
                            });
                        }
                    }
                    wasWallpaperPollingEnabled = wallpaperPollingEnabled;

                    // Pace against a fixed 60 Hz schedule so small sleep overshoots do
                    // not accumulate. If we fall far behind, resync instead of bursting.
                    nextFrameMs += FrameIntervalMs;
                    var remainingMs = nextFrameMs - clock.Elapsed.TotalMilliseconds;
                    if (remainingMs >= 1)
                    {
                        Thread.Sleep((int)remainingMs);
                    }
                    else if (remainingMs < -FrameIntervalMs * 4)
                    {
                        nextFrameMs = clock.Elapsed.TotalMilliseconds;
                    }
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine($"[AudioBridge] Capture encountered an exception: {ex.Message}. Re-initializing stream...");

                    if (capture != null)
                    {
                        try
                        {
                            capture.Dispose();
                        }
                        catch
                        {
                            // Ignore disposal errors of invalidated streams
                        }
                        capture = null;
                    }

                    Thread.Sleep(1000);
                    nextFrameMs = clock.Elapsed.TotalMilliseconds;
                }
            }
        }
        finally
        {
            if (capture != null)
            {
                try
                {
                    capture.Dispose();
                }
                catch
                {
                    // Ignore cleanup errors on exit.
                }
            }
            if (timerPeriodSet)
            {
                try
                {
                    timeEndPeriod(1);
                }
                catch
                {
                    // Ignore cleanup errors.
                }
            }
        }
    }
}

internal static class WallpaperPollingControl
{
    private static int _enabled;
    private static int _mediaEnabled;
    private static readonly object BottomWindowsLock = new();
    private static IntPtr[] _bottomWindows = Array.Empty<IntPtr>();

    internal static bool Enabled => Volatile.Read(ref _enabled) == 1;
    internal static bool MediaEnabled => Volatile.Read(ref _mediaEnabled) == 1;

    internal static IntPtr[] GetBottomWindows()
    {
        lock (BottomWindowsLock)
        {
            return _bottomWindows;
        }
    }

    internal static void StartReading()
    {
        _ = Task.Run(ReadCommands);
    }

    private static void ReadCommands()
    {
        try
        {
            string? line;
            while ((line = Console.ReadLine()) != null)
            {
                TryApplyCommand(line);
            }
        }
        finally
        {
            // Exit when stdin closes (parent process terminated) so no orphaned helper lingers.
            Program.RequestExit();
        }
    }

    internal static bool TryApplyCommand(string line)
    {
        try
        {
            using JsonDocument document = JsonDocument.Parse(line);
            JsonElement root = document.RootElement;
            if (
                root.ValueKind != JsonValueKind.Object ||
                !root.TryGetProperty("type", out JsonElement type) ||
                type.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("value", out JsonElement value)
            )
            {
                return false;
            }

            string? commandType = type.GetString();
            if (commandType == "wallpaper-enabled")
            {
                if (value.ValueKind != JsonValueKind.True && value.ValueKind != JsonValueKind.False)
                {
                    return false;
                }
                Volatile.Write(ref _enabled, value.GetBoolean() ? 1 : 0);
                return true;
            }

            if (commandType == "media-enabled")
            {
                if (value.ValueKind != JsonValueKind.True && value.ValueKind != JsonValueKind.False)
                {
                    return false;
                }
                bool enabled = value.GetBoolean();
                Volatile.Write(ref _mediaEnabled, enabled ? 1 : 0);
                MediaSessionTracker.NotifyStateChanged(enabled);
                return true;
            }

            if (commandType == "bottom-windows")
            {
                if (value.ValueKind != JsonValueKind.Array)
                {
                    return false;
                }
                var handles = new List<IntPtr>();
                foreach (JsonElement item in value.EnumerateArray())
                {
                    if (item.ValueKind == JsonValueKind.String && long.TryParse(item.GetString(), out long parsed) && parsed != 0)
                    {
                        handles.Add((IntPtr)parsed);
                    }
                    else if (item.ValueKind == JsonValueKind.Number && item.TryGetInt64(out long numeric) && numeric != 0)
                    {
                        handles.Add((IntPtr)numeric);
                    }
                }
                lock (BottomWindowsLock)
                {
                    _bottomWindows = handles.ToArray();
                }
                WindowZOrderHelper.EnforceNow(true);
                return true;
            }

            return false;
        }
        catch (JsonException)
        {
            return false;
        }
    }
}

internal static class WindowZOrderHelper
{
    private static readonly IntPtr HwndTop = IntPtr.Zero;
    private const uint SwpNosize = 0x0001;
    private const uint SwpNomove = 0x0002;
    private const uint SwpNoactivate = 0x0010;
    private const uint SwpNoownerzorder = 0x0200;
    private const uint SwpAsyncwindowpos = 0x4000;
    private const uint SwpFlags = SwpNosize | SwpNomove | SwpNoactivate | SwpNoownerzorder | SwpAsyncwindowpos;
    private const int SwShowNoActivate = 4;
    private const uint GwHwndNext = 2;
    private const int GwlExstyle = -20;
    private const int WsExTopmost = 0x00000008;
    private const int DwmwaCloaked = 14;

    [StructLayout(LayoutKind.Sequential)]
    private struct Rect
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern IntPtr GetTopWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr hWnd, out Rect lpRect);

    [DllImport("user32.dll")]
    private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindowEx(IntPtr parentHandle, IntPtr childAfter, string? lclassName, string? windowTitle);

    [DllImport("dwmapi.dll")]
    private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

    internal static void Start()
    {
        _ = Task.Run(RunLoop);
    }

    private static bool IsDesktopHostWindow(IntPtr hwnd, string className)
    {
        if (className == "Progman")
        {
            return true;
        }
        if (className == "WorkerW")
        {
            return FindWindowEx(hwnd, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero;
        }
        return false;
    }

    private static bool IsSystemOverlayOrHelperClass(string className)
    {
        return className == "Shell_TrayWnd"
            || className == "Shell_SecondaryTrayWnd"
            || className == "EdgeUiInputWndClass"
            || className == "IME"
            || className == "MSCTFIME UI"
            || className == "Windows.UI.Core.CoreWindow"
            || className == "ApplicationFrameInputSinkWindow";
    }

    private static (IntPtr InsertAfter, bool AllCorrect) InspectBottomZOrder(HashSet<IntPtr> managedSet)
    {
        var classBuf = new System.Text.StringBuilder(64);
        IntPtr lastNormalApp = IntPtr.Zero;
        bool sawDesktop = false;
        var seenManagedBeforeDesktop = new HashSet<IntPtr>();
        bool anyNormalAfterManaged = false;

        IntPtr cursor = GetTopWindow(IntPtr.Zero);
        int steps = 0;

        while (cursor != IntPtr.Zero && steps < 512)
        {
            steps++;

            if (managedSet.Contains(cursor))
            {
                if (!sawDesktop)
                {
                    seenManagedBeforeDesktop.Add(cursor);
                }
                cursor = GetWindow(cursor, GwHwndNext);
                continue;
            }

            if ((GetWindowLong(cursor, GwlExstyle) & WsExTopmost) != 0)
            {
                cursor = GetWindow(cursor, GwHwndNext);
                continue;
            }

            if (!IsWindowVisible(cursor) || IsIconic(cursor))
            {
                cursor = GetWindow(cursor, GwHwndNext);
                continue;
            }

            if (!GetWindowRect(cursor, out Rect rect) || (rect.Right - rect.Left) <= 0 || (rect.Bottom - rect.Top) <= 0)
            {
                cursor = GetWindow(cursor, GwHwndNext);
                continue;
            }

            int cloaked = 0;
            _ = DwmGetWindowAttribute(cursor, DwmwaCloaked, out cloaked, sizeof(int));
            if (cloaked != 0)
            {
                cursor = GetWindow(cursor, GwHwndNext);
                continue;
            }

            classBuf.Clear();
            int len = GetClassName(cursor, classBuf, classBuf.Capacity);
            string cls = len > 0 ? classBuf.ToString() : "";

            if (IsDesktopHostWindow(cursor, cls))
            {
                sawDesktop = true;
                break;
            }

            if (!IsSystemOverlayOrHelperClass(cls))
            {
                if (seenManagedBeforeDesktop.Count > 0)
                {
                    anyNormalAfterManaged = true;
                }
                lastNormalApp = cursor;
            }

            cursor = GetWindow(cursor, GwHwndNext);
        }

        bool allCorrect = seenManagedBeforeDesktop.Count == managedSet.Count && !anyNormalAfterManaged;
        IntPtr insertAfter = lastNormalApp != IntPtr.Zero ? lastNormalApp : HwndTop;
        return (insertAfter, allCorrect);
    }

    internal static void EnforceNow(bool force = false)
    {
        try
        {
            IntPtr[] handles = WallpaperPollingControl.GetBottomWindows();
            if (handles.Length == 0)
            {
                return;
            }

            var validHandles = new List<IntPtr>(handles.Length);
            bool anyRestored = false;
            foreach (IntPtr hwnd in handles)
            {
                if (hwnd == IntPtr.Zero || !IsWindow(hwnd))
                {
                    continue;
                }
                if (IsIconic(hwnd))
                {
                    ShowWindowAsync(hwnd, SwShowNoActivate);
                    anyRestored = true;
                }
                validHandles.Add(hwnd);
            }

            if (validHandles.Count == 0)
            {
                return;
            }

            var managedSet = new HashSet<IntPtr>(validHandles);
            var (insertAfter, allCorrect) = InspectBottomZOrder(managedSet);
            if (!force && !anyRestored && allCorrect)
            {
                return;
            }

            foreach (IntPtr hwnd in validHandles)
            {
                SetWindowPos(hwnd, insertAfter, 0, 0, 0, 0, SwpFlags);
                insertAfter = hwnd;
            }
        }
        catch
        {
            // Ignore transient Win32 errors if a window closes concurrently.
        }
    }

    private static async Task RunLoop()
    {
        IntPtr lastForeground = IntPtr.Zero;
        long lastPeriodicTicks = 0;

        while (true)
        {
            IntPtr[] handles = WallpaperPollingControl.GetBottomWindows();
            if (handles.Length > 0)
            {
                IntPtr fg = GetForegroundWindow();
                long nowTicks = Environment.TickCount64;
                if (fg != lastForeground || nowTicks - lastPeriodicTicks >= 4000)
                {
                    lastForeground = fg;
                    lastPeriodicTicks = nowTicks;
                    EnforceNow(false);
                }
                await Task.Delay(500).ConfigureAwait(false);
            }
            else
            {
                lastForeground = IntPtr.Zero;
                await Task.Delay(600).ConfigureAwait(false);
            }
        }
    }
}

internal static class MediaSessionTracker
{
    private static readonly object StateLock = new();
    private static GlobalSystemMediaTransportControlsSessionManager? _manager;
    private static GlobalSystemMediaTransportControlsSession? _trackedSession;
    private static string _trackedSourceAppId = "";
    private static int _propsDirty = 1;
    private static string _cachedTitle = "";
    private static string _cachedArtist = "";
    private static string _cachedAlbum = "";
    private static long _lastPropsFetchAtMs;
    private static string _lastSignature = "";
    private static string _lastStatus = "";
    private static long _lastAnchorPosMs;
    private static long _lastAnchorAtMs;
    private static long _lastEmitAtMs;
    private static bool _wasActive;

    internal static void Start()
    {
        _ = Task.Run(RunLoop);
    }

    internal static void NotifyStateChanged(bool enabled)
    {
        bool shouldEmitInactive = false;
        lock (StateLock)
        {
            if (!enabled)
            {
                shouldEmitInactive = _wasActive;
                DetachTrackedSession();
                _lastSignature = "";
                _lastStatus = "";
                _wasActive = false;
            }
            else
            {
                _lastEmitAtMs = 0;
                _lastSignature = "__refresh__";
                Volatile.Write(ref _propsDirty, 1);
            }
        }

        if (shouldEmitInactive)
        {
            EmitInactive(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
        }
    }

    private static void OnManagerSessionsChanged(object? sender, object args)
    {
        Volatile.Write(ref _propsDirty, 1);
    }

    private static void OnMediaPropertiesChanged(GlobalSystemMediaTransportControlsSession sender, MediaPropertiesChangedEventArgs args)
    {
        Volatile.Write(ref _propsDirty, 1);
    }

    private static void AttachSession(GlobalSystemMediaTransportControlsSession? session)
    {
        string nextAppId = session?.SourceAppUserModelId ?? "";
        lock (StateLock)
        {
            if (session != null && _trackedSession != null && _trackedSourceAppId == nextAppId)
            {
                return;
            }

            DetachTrackedSession();
            _trackedSession = session;
            _trackedSourceAppId = nextAppId;
            if (_trackedSession != null)
            {
                try
                {
                    _trackedSession.MediaPropertiesChanged += OnMediaPropertiesChanged;
                }
                catch
                {
                    // Ignore if COM session already closed.
                }
            }

            _cachedTitle = "";
            _cachedArtist = "";
            _cachedAlbum = "";
            _lastPropsFetchAtMs = 0;
            Volatile.Write(ref _propsDirty, 1);
        }
    }

    private static void DetachTrackedSession()
    {
        if (_trackedSession == null)
        {
            return;
        }

        try
        {
            _trackedSession.MediaPropertiesChanged -= OnMediaPropertiesChanged;
        }
        catch
        {
            // Ignore COM teardown errors.
        }

        _trackedSession = null;
        _trackedSourceAppId = "";
        _cachedTitle = "";
        _cachedArtist = "";
        _cachedAlbum = "";
        Volatile.Write(ref _propsDirty, 1);
    }

    private static void DetachManager()
    {
        if (_manager == null)
        {
            return;
        }

        try
        {
            _manager.CurrentSessionChanged -= OnManagerSessionsChanged;
            _manager.SessionsChanged -= OnManagerSessionsChanged;
        }
        catch
        {
            // Ignore COM teardown errors.
        }

        _manager = null;
    }

    private static async Task RunLoop()
    {
        while (true)
        {
            if (!WallpaperPollingControl.MediaEnabled)
            {
                await Task.Delay(400).ConfigureAwait(false);
                continue;
            }

            try
            {
                if (_manager == null)
                {
                    _manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask().ConfigureAwait(false);
                    if (_manager != null)
                    {
                        try
                        {
                            _manager.CurrentSessionChanged += OnManagerSessionsChanged;
                            _manager.SessionsChanged += OnManagerSessionsChanged;
                        }
                        catch
                        {
                            // Ignore optional event hook failures.
                        }
                    }
                }

                await PollOnceAsync().ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"[MediaTracker] Poll error: {ex.Message}");
                lock (StateLock)
                {
                    DetachTrackedSession();
                }
                DetachManager();
            }

            await Task.Delay(string.Equals(_lastStatus, "playing", StringComparison.Ordinal) ? 180 : 450).ConfigureAwait(false);
        }
    }

    private static string MapStatus(GlobalSystemMediaTransportControlsSessionPlaybackStatus status)
    {
        return status switch
        {
            GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing => "playing",
            GlobalSystemMediaTransportControlsSessionPlaybackStatus.Paused => "paused",
            _ => "stopped"
        };
    }

    private static async Task PollOnceAsync()
    {
        var manager = _manager;
        if (manager == null)
        {
            return;
        }

        GlobalSystemMediaTransportControlsSession? selected = null;
        try
        {
            var sessions = manager.GetSessions();
            if (sessions != null)
            {
                foreach (var session in sessions)
                {
                    if (session == null) continue;
                    try
                    {
                        var info = session.GetPlaybackInfo();
                        if (info != null && info.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing)
                        {
                            selected = session;
                            break;
                        }
                    }
                    catch
                    {
                        // Ignore stale session closing concurrently.
                    }
                }
            }
        }
        catch
        {
            // Fall through to GetCurrentSession fallback.
        }

        if (selected == null)
        {
            try
            {
                selected = manager.GetCurrentSession();
            }
            catch
            {
                selected = null;
            }
        }

        long nowUnixMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        long monoMs = Environment.TickCount64;

        if (selected == null)
        {
            bool emitStopped = false;
            lock (StateLock)
            {
                DetachTrackedSession();
                if (_wasActive)
                {
                    _wasActive = false;
                    _lastSignature = "";
                    _lastStatus = "";
                    emitStopped = true;
                }
            }
            if (emitStopped)
            {
                EmitInactive(nowUnixMs);
            }
            return;
        }

        AttachSession(selected);

        var playbackInfo = selected.GetPlaybackInfo();
        string status = playbackInfo != null ? MapStatus(playbackInfo.PlaybackStatus) : "stopped";

        if (Interlocked.Exchange(ref _propsDirty, 0) == 1 || (monoMs - Volatile.Read(ref _lastPropsFetchAtMs) >= 15000))
        {
            var props = await selected.TryGetMediaPropertiesAsync().AsTask().ConfigureAwait(false);
            lock (StateLock)
            {
                _cachedTitle = (props?.Title ?? "").Trim();
                _cachedArtist = (props?.Artist ?? "").Trim();
                _cachedAlbum = (props?.AlbumTitle ?? "").Trim();
                Volatile.Write(ref _lastPropsFetchAtMs, monoMs);
            }
        }

        string title;
        string artist;
        string album;
        lock (StateLock)
        {
            title = _cachedTitle;
            artist = _cachedArtist;
            album = _cachedAlbum;
        }

        if (string.IsNullOrEmpty(title) || status == "stopped")
        {
            bool emitStopped = false;
            lock (StateLock)
            {
                if (_wasActive)
                {
                    _wasActive = false;
                    _lastSignature = "";
                    _lastStatus = "";
                    emitStopped = true;
                }
            }
            if (emitStopped)
            {
                EmitInactive(nowUnixMs);
            }
            return;
        }

        var timeline = selected.GetTimelineProperties();
        double rawPosMs = timeline != null ? Math.Max(0, timeline.Position.TotalMilliseconds) : 0;
        double startMs = timeline != null ? Math.Max(0, timeline.StartTime.TotalMilliseconds) : 0;
        double endMs = timeline != null ? Math.Max(0, timeline.EndTime.TotalMilliseconds) : 0;
        double relativePosMs = startMs > 0 && rawPosMs >= startMs ? rawPosMs - startMs : rawPosMs;
        double durationMs = endMs > startMs ? Math.Max(0, endMs - startMs) : Math.Max(0, endMs);

        long effectivePosMs = (long)Math.Round(relativePosMs);
        if (timeline != null && status == "playing" && timeline.LastUpdatedTime.Year >= 2020)
        {
            double sinceUpdateMs = (DateTimeOffset.UtcNow - timeline.LastUpdatedTime).TotalMilliseconds;
            if (sinceUpdateMs >= 0 && sinceUpdateMs < 7_200_000)
            {
                effectivePosMs = (long)Math.Round(relativePosMs + sinceUpdateMs);
            }
        }
        if (durationMs > 0 && effectivePosMs > (long)durationMs)
        {
            effectivePosMs = (long)durationMs;
        }

        string appId = selected.SourceAppUserModelId ?? "";
        string signature = $"{appId}|{title}|{artist}|{album}|{(long)Math.Round(durationMs)}";

        bool shouldEmit = false;
        lock (StateLock)
        {
            bool trackChanged = signature != _lastSignature;
            bool statusChanged = status != _lastStatus;
            long projectedPosMs = _lastStatus == "playing"
                ? _lastAnchorPosMs + Math.Max(0, monoMs - _lastAnchorAtMs)
                : _lastAnchorPosMs;
            bool seeked = !trackChanged && Math.Abs(effectivePosMs - projectedPosMs) > 160;
            bool heartbeatDue = status == "playing" && (monoMs - _lastEmitAtMs >= 2500);

            if (!_wasActive || trackChanged || statusChanged || seeked || heartbeatDue)
            {
                _wasActive = true;
                _lastSignature = signature;
                _lastStatus = status;
                _lastAnchorPosMs = effectivePosMs;
                _lastAnchorAtMs = monoMs;
                _lastEmitAtMs = monoMs;
                shouldEmit = true;
            }
        }

        if (shouldEmit)
        {
            var payload = JsonSerializer.Serialize(new
            {
                type = "media",
                active = true,
                title,
                artist,
                album,
                sourceApp = appId,
                status,
                positionMs = effectivePosMs,
                durationMs = (long)Math.Round(durationMs),
                updatedAtMs = nowUnixMs
            });
            Program.WriteStdoutLine(payload);
        }
    }

    private static void EmitInactive(long nowUnixMs)
    {
        var payload = JsonSerializer.Serialize(new
        {
            type = "media",
            active = false,
            title = "",
            artist = "",
            album = "",
            sourceApp = "",
            status = "stopped",
            positionMs = 0,
            durationMs = 0,
            updatedAtMs = nowUnixMs
        });
        Program.WriteStdoutLine(payload);
    }
}

internal sealed class WasapiLoopbackCapture : IDisposable
{
    private static readonly Guid ClsidMmDeviceEnumerator = new("BCDE0395-E52F-467C-8E3D-C4579291692E");
    private static readonly Guid IidIAudioClient = new("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2");
    private static readonly Guid IidIAudioCaptureClient = new("C8ADBD64-E71E-48a0-A4DE-185C395CD317");
    private static readonly Guid KsdDataFormatSubtypePcm = new("00000001-0000-0010-8000-00AA00389B71");
    private static readonly Guid KsdDataFormatSubtypeIeeeFloat = new("00000003-0000-0010-8000-00AA00389B71");

    private readonly IMMDeviceEnumerator _deviceEnumerator;
    private readonly IMMDevice _device;
    private readonly string _deviceId;
    private DateTime _lastDeviceCheck = DateTime.MinValue;
    private readonly IAudioClient _audioClient;
    private readonly IAudioCaptureClient _captureClient;
    private IntPtr _mixFormatPointer;
    private readonly WaveFormatEx _mixFormat;
    private readonly SampleFormat _sampleFormat;
    private readonly int _bytesPerSample;
    private readonly int _channelCount;
    private byte[] _sampleBuffer = Array.Empty<byte>();
    private bool _isStarted;
    private double _lastLevel;
    private readonly BandAnalyzer _bands;

    public WasapiLoopbackCapture()
    {
        try
        {
            // MMDevice gives us the current default speaker/device on Windows.
            var enumeratorType = Type.GetTypeFromCLSID(ClsidMmDeviceEnumerator)
                ?? throw new InvalidOperationException("Could not create the Windows audio device enumerator.");

            _deviceEnumerator = (IMMDeviceEnumerator)Activator.CreateInstance(enumeratorType)!;

            Marshal.ThrowExceptionForHR(
                _deviceEnumerator.GetDefaultAudioEndpoint(EDataFlow.eRender, ERole.eMultimedia, out _device));

            Marshal.ThrowExceptionForHR(_device.GetId(out var deviceId));
            _deviceId = deviceId;

            var audioClientGuid = IidIAudioClient;
            Marshal.ThrowExceptionForHR(
                _device.Activate(ref audioClientGuid, ClsCtx.CLSCTX_ALL, IntPtr.Zero, out var audioClientObject));

            _audioClient = (IAudioClient)audioClientObject;

            // The shared-mode mix format is the simplest format to use for loopback capture.
            Marshal.ThrowExceptionForHR(_audioClient.GetMixFormat(out _mixFormatPointer));
            _mixFormat = Marshal.PtrToStructure<WaveFormatEx>(_mixFormatPointer);

            (_sampleFormat, _bytesPerSample) = DetectSampleFormat(_mixFormatPointer, _mixFormat);
            _channelCount = _mixFormat.nChannels;
            _bands = new BandAnalyzer((int)_mixFormat.nSamplesPerSec);

            Marshal.ThrowExceptionForHR(_audioClient.GetDevicePeriod(out var defaultPeriod, out var minimumPeriod));
            var bufferDuration = Math.Max(minimumPeriod, TimeSpan.FromMilliseconds(10).Ticks);

            Marshal.ThrowExceptionForHR(
                _audioClient.Initialize(
                    AudioClientShareMode.Shared,
                    AudioClientStreamFlags.Loopback,
                    bufferDuration,
                    0,
                    _mixFormatPointer,
                    IntPtr.Zero));

            var captureClientGuid = IidIAudioCaptureClient;
            Marshal.ThrowExceptionForHR(
                _audioClient.GetService(ref captureClientGuid, out var captureClientObject));

            _captureClient = (IAudioCaptureClient)captureClientObject;

            Marshal.ThrowExceptionForHR(_audioClient.Start());
            _isStarted = true;
        }
        catch
        {
            Dispose();
            throw;
        }
    }

    public AudioLevel ReadLevel()
    {
        double sumSquares = 0;
        var sampleCount = 0;

        while (true)
        {
            Marshal.ThrowExceptionForHR(_captureClient.GetNextPacketSize(out var nextPacketFrames));

            if (nextPacketFrames == 0)
            {
                break;
            }

            IntPtr dataPointer = IntPtr.Zero;
            uint framesRead = 0;

            Marshal.ThrowExceptionForHR(
                _captureClient.GetBuffer(
                    out dataPointer,
                    out framesRead,
                    out var flags,
                    out _,
                    out _));

            try
            {
                if ((flags & AudioClientBufferFlags.Silent) != 0)
                {
                    // Treat WASAPI silent packets like no active audio so both RMS and bands
                    // decay smoothly by 0.92 without running an FFT on zero frames.
                    continue;
                }

                AccumulateSamples(dataPointer, (int)framesRead, ref sumSquares, ref sampleCount);
            }
            finally
            {
                Marshal.ThrowExceptionForHR(_captureClient.ReleaseBuffer(framesRead));
            }
        }

        if (sampleCount > 0)
        {
            // RMS gives us a smooth loudness-style value for the visualizer.
            _lastLevel = Math.Sqrt(sumSquares / sampleCount);
        }
        else
        {
            // When no packet arrives, decay gently instead of snapping to zero.
            _lastLevel *= 0.92;
        }

        // Bands use the same rule: recompute when new samples arrived, otherwise
        // decay by the same 0.92 factor.
        var (bass, mids, highs) = _bands.Analyze();
        return new AudioLevel(Math.Clamp(_lastLevel, 0, 1), bass, mids, highs);
    }

    public bool HasDefaultDeviceChanged()
    {
        var now = DateTime.UtcNow;
        if ((now - _lastDeviceCheck).TotalMilliseconds < 500)
        {
            return false;
        }

        _lastDeviceCheck = now;

        IMMDevice? currentDefaultDevice = null;
        try
        {
            int hr = _deviceEnumerator.GetDefaultAudioEndpoint(EDataFlow.eRender, ERole.eMultimedia, out currentDefaultDevice);
            if (hr != 0 || currentDefaultDevice == null)
            {
                return false;
            }

            hr = currentDefaultDevice.GetId(out var currentId);
            if (hr != 0 || string.IsNullOrEmpty(currentId))
            {
                return false;
            }

            return !string.Equals(currentId, _deviceId, StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
        finally
        {
            if (currentDefaultDevice != null)
            {
                Marshal.ReleaseComObject(currentDefaultDevice);
            }
        }
    }

    // RMS accumulation is unchanged (every channel sample counts). Each frame is
    // also folded to mono (channel average) for the band analyzer.
    private void AccumulateSamples(IntPtr dataPointer, int frameCount, ref double sumSquares, ref int totalSamples)
    {
        var channels = Math.Max(1, _channelCount);
        var sampleCount = checked(frameCount * channels);
        var byteCount = checked(sampleCount * _bytesPerSample);
        EnsureSampleBufferSize(byteCount);
        Marshal.Copy(dataPointer, _sampleBuffer, 0, byteCount);

        var offset = 0;
        for (var frameIndex = 0; frameIndex < frameCount; frameIndex++)
        {
            double mono = 0;
            for (var channel = 0; channel < channels; channel++)
            {
                var sample = ReadNormalizedSample(_sampleBuffer, offset);
                offset += _bytesPerSample;

                sumSquares += sample * sample;
                totalSamples++;
                mono += sample;
            }

            _bands.Push(mono / channels);
        }
    }

    private double ReadNormalizedSample(byte[] buffer, int offset)
    {
        return _sampleFormat switch
        {
            SampleFormat.Float32 => ClampAudioSample(BitConverter.ToSingle(buffer, offset)),
            SampleFormat.Pcm16 => BitConverter.ToInt16(buffer, offset) / 32768.0,
            SampleFormat.Pcm24 => ReadInt24(buffer, offset) / 8388608.0,
            SampleFormat.Pcm32 => BitConverter.ToInt32(buffer, offset) / 2147483648.0,
            _ => throw new NotSupportedException("Unsupported sample format.")
        };
    }

    private static double ClampAudioSample(double value)
    {
        if (!double.IsFinite(value))
        {
            return 0;
        }

        if (value > 1)
        {
            return 1;
        }

        if (value < -1)
        {
            return -1;
        }

        return value;
    }

    private static int ReadInt24(byte[] buffer, int offset)
    {
        var value = buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);

        if ((value & 0x0080_0000) != 0)
        {
            value |= unchecked((int)0xFF00_0000);
        }

        return value;
    }

    private void EnsureSampleBufferSize(int requiredSize)
    {
        if (_sampleBuffer.Length >= requiredSize)
        {
            return;
        }

        _sampleBuffer = new byte[requiredSize];
    }

    private static (SampleFormat Format, int BytesPerSample) DetectSampleFormat(IntPtr mixFormatPointer, WaveFormatEx mixFormat)
    {
        var channelCount = Math.Max(1, (int)mixFormat.nChannels);
        var bytesPerSample = mixFormat.nBlockAlign / channelCount;

        return mixFormat.wFormatTag switch
        {
            WaveFormatTags.Pcm => bytesPerSample switch
            {
                2 => (SampleFormat.Pcm16, bytesPerSample),
                3 => (SampleFormat.Pcm24, bytesPerSample),
                4 => (SampleFormat.Pcm32, bytesPerSample),
                _ => throw new NotSupportedException($"Unsupported PCM sample size: {bytesPerSample} bytes.")
            },
            WaveFormatTags.IeeeFloat when bytesPerSample == 4 => (SampleFormat.Float32, bytesPerSample),
            WaveFormatTags.Extensible => DetectExtensibleFormat(mixFormatPointer, bytesPerSample),
            _ => throw new NotSupportedException($"Unsupported wave format tag: 0x{mixFormat.wFormatTag:X4}.")
        };
    }

    private static (SampleFormat Format, int BytesPerSample) DetectExtensibleFormat(IntPtr mixFormatPointer, int bytesPerSample)
    {
        var extensible = Marshal.PtrToStructure<WaveFormatExtensible>(mixFormatPointer);

        if (extensible.SubFormat == KsdDataFormatSubtypeIeeeFloat && bytesPerSample == 4)
        {
            return (SampleFormat.Float32, bytesPerSample);
        }

        if (extensible.SubFormat == KsdDataFormatSubtypePcm)
        {
            return bytesPerSample switch
            {
                2 => (SampleFormat.Pcm16, bytesPerSample),
                3 => (SampleFormat.Pcm24, bytesPerSample),
                4 => (SampleFormat.Pcm32, bytesPerSample),
                _ => throw new NotSupportedException($"Unsupported extensible PCM sample size: {bytesPerSample} bytes.")
            };
        }

        throw new NotSupportedException($"Unsupported extensible sub-format: {extensible.SubFormat}.");
    }

    private static void SafeReleaseCom(object? comObj)
    {
        if (comObj != null && Marshal.IsComObject(comObj))
        {
            try
            {
                Marshal.ReleaseComObject(comObj);
            }
            catch
            {
                // Ignore COM teardown errors during disconnect or exit.
            }
        }
    }

    public void Dispose()
    {
        if (_isStarted && _audioClient != null)
        {
            try
            {
                _audioClient.Stop();
            }
            catch
            {
                // Endpoint may already be invalidated on disconnect.
            }
            _isStarted = false;
        }

        if (_mixFormatPointer != IntPtr.Zero)
        {
            Marshal.FreeCoTaskMem(_mixFormatPointer);
            _mixFormatPointer = IntPtr.Zero;
        }

        SafeReleaseCom(_captureClient);
        SafeReleaseCom(_audioClient);
        SafeReleaseCom(_device);
        SafeReleaseCom(_deviceEnumerator);
    }
}

internal readonly record struct AudioLevel(double Value, double Bass, double Mids, double Highs);

/// <summary>
/// Mono ring buffer + Hann-windowed radix-2 FFT that reports band RMS levels on
/// the same scale as the overall RMS "value" (a full-scale sine in a band reads
/// ~0.707 before tilt gain). Bands follow the device's actual sample rate:
/// bass 20-250 Hz, mids 250-2500 Hz, highs 2500-16000 Hz (capped below Nyquist).
/// </summary>
internal sealed class BandAnalyzer
{
    // 2048 samples = ~43 ms at 48 kHz with ~23 Hz bins, enough to resolve bass.
    // At 60 Hz the window overlaps the previous one by ~60%.
    public const int FftSize = 2048;

    private const double BassLowHz = 20;
    private const double BassHighHz = 250;
    private const double MidsHighHz = 2500;
    private const double HighsHighHz = 16000;

    // Spectral tilt compensation: mastered music carries much less energy up
    // high, so mids and highs are lifted to land near the overall level.
    private const double BassGain = 1.0;
    private const double MidsGain = 1.4;
    private const double HighsGain = 2.8;

    private const double SilentDecay = 0.92; // same as the RMS value's decay

    private readonly int _sampleRate;
    private readonly float[] _ring = new float[FftSize];
    private int _writeIndex;
    private int _pendingSamples;

    private readonly double[] _window = new double[FftSize];
    private readonly double _windowPower;
    private readonly int[] _bitReverse = new int[FftSize];
    private readonly double[] _cos = new double[FftSize / 2];
    private readonly double[] _sin = new double[FftSize / 2];
    private readonly double[] _re = new double[FftSize];
    private readonly double[] _im = new double[FftSize];

    private readonly int _bassStart;
    private readonly int _bassEnd;
    private readonly int _midsEnd;
    private readonly int _highsEnd;

    private double _bass;
    private double _mids;
    private double _highs;

    public BandAnalyzer(int sampleRate)
    {
        _sampleRate = sampleRate > 0 ? sampleRate : 48000;

        double power = 0;
        for (var i = 0; i < FftSize; i++)
        {
            _window[i] = 0.5 - 0.5 * Math.Cos(2 * Math.PI * i / (FftSize - 1));
            power += _window[i] * _window[i];
        }
        _windowPower = power;

        var bits = (int)Math.Log2(FftSize);
        for (var i = 0; i < FftSize; i++)
        {
            var reversed = 0;
            for (var b = 0; b < bits; b++)
            {
                reversed |= ((i >> b) & 1) << (bits - 1 - b);
            }
            _bitReverse[i] = reversed;
        }

        for (var i = 0; i < FftSize / 2; i++)
        {
            _cos[i] = Math.Cos(-2 * Math.PI * i / FftSize);
            _sin[i] = Math.Sin(-2 * Math.PI * i / FftSize);
        }

        // Bin k covers k * binHz; each band takes bins in [start, end).
        var binHz = (double)_sampleRate / FftSize;
        var maxBin = FftSize / 2;
        _bassStart = Math.Max(1, (int)Math.Round(BassLowHz / binHz));
        _bassEnd = Math.Clamp((int)Math.Round(BassHighHz / binHz), _bassStart + 1, maxBin);
        _midsEnd = Math.Clamp((int)Math.Round(MidsHighHz / binHz), _bassEnd + 1, maxBin);
        var highsTopHz = Math.Min(HighsHighHz, _sampleRate * 0.45);
        _highsEnd = Math.Clamp((int)Math.Round(highsTopHz / binHz), _midsEnd + 1, maxBin);
    }

    public int SampleRate => _sampleRate;

    public void Push(double sample)
    {
        _ring[_writeIndex] = (float)sample;
        _writeIndex = (_writeIndex + 1) % FftSize;
        if (_pendingSamples < FftSize) _pendingSamples++;
    }

    public void PushSilence(int count)
    {
        if (count <= 0) return;
        if (count >= FftSize)
        {
            Array.Clear(_ring);
            _writeIndex = 0;
            _pendingSamples = FftSize;
            return;
        }
        for (var i = 0; i < count; i++)
        {
            Push(0);
        }
    }

    public (double Bass, double Mids, double Highs) Analyze()
    {
        if (_pendingSamples == 0)
        {
            _bass *= SilentDecay;
            _mids *= SilentDecay;
            _highs *= SilentDecay;
            return (_bass, _mids, _highs);
        }

        _pendingSamples = 0;

        // Oldest sample first, windowed, in bit-reversed order.
        for (var i = 0; i < FftSize; i++)
        {
            var source = (_writeIndex + i) % FftSize;
            var target = _bitReverse[i];
            _re[target] = _ring[source] * _window[i];
            _im[target] = 0;
        }

        for (var size = 2; size <= FftSize; size <<= 1)
        {
            var half = size >> 1;
            var step = FftSize / size;
            for (var start = 0; start < FftSize; start += size)
            {
                for (var k = 0; k < half; k++)
                {
                    var wr = _cos[k * step];
                    var wi = _sin[k * step];
                    var a = start + k;
                    var b = a + half;
                    var tr = _re[b] * wr - _im[b] * wi;
                    var ti = _re[b] * wi + _im[b] * wr;
                    _re[b] = _re[a] - tr;
                    _im[b] = _im[a] - ti;
                    _re[a] += tr;
                    _im[a] += ti;
                }
            }
        }

        _bass = Normalize(BandPower(_bassStart, _bassEnd), BassGain);
        _mids = Normalize(BandPower(_bassEnd, _midsEnd), MidsGain);
        _highs = Normalize(BandPower(_midsEnd, _highsEnd), HighsGain);
        return (_bass, _mids, _highs);
    }

    private double BandPower(int start, int end)
    {
        double sum = 0;
        for (var k = start; k < end; k++)
        {
            sum += _re[k] * _re[k] + _im[k] * _im[k];
        }
        return sum;
    }

    // Parseval: windowed mean square = (2 / N) * sum(|X_k|^2) / sum(w^2) for
    // one-sided bins, giving the band's RMS on the same scale as "value".
    private double Normalize(double bandPower, double gain)
    {
        var rms = Math.Sqrt(2 * bandPower / (FftSize * _windowPower)) * gain;
        return double.IsFinite(rms) ? Math.Clamp(rms, 0, 1) : 0;
    }

    /// <summary>
    /// Feeds pure tones at 44.1 and 48 kHz and checks each lands in its band.
    /// Prints one JSON line per case; exits with code 1 if any check fails.
    /// </summary>
    public static void RunSelfTest()
    {
        var failures = 0;
        foreach (var rate in new[] { 44100, 48000 })
        {
            foreach (var (hz, expected) in new[] { (60.0, "bass"), (150.0, "bass"), (1000.0, "mids"), (6000.0, "highs"), (10000.0, "highs") })
            {
                var analyzer = new BandAnalyzer(rate);
                for (var i = 0; i < FftSize; i++)
                {
                    analyzer.Push(0.5 * Math.Sin(2 * Math.PI * hz * i / rate));
                }
                var (bass, mids, highs) = analyzer.Analyze();
                var dominant = bass >= mids && bass >= highs ? "bass" : mids >= highs ? "mids" : "highs";
                var pass = dominant == expected;
                if (!pass) failures++;
                Console.WriteLine(JsonSerializer.Serialize(new { rate, hz, bass, mids, highs, dominant, pass }));
            }

            var silent = new BandAnalyzer(rate);
            silent.PushSilence(FftSize);
            var quiet = silent.Analyze();
            var silentPass = quiet.Bass == 0 && quiet.Mids == 0 && quiet.Highs == 0;
            if (!silentPass) failures++;
            Console.WriteLine(JsonSerializer.Serialize(new { rate, hz = 0, quiet.Bass, quiet.Mids, quiet.Highs, pass = silentPass }));
        }

        Environment.Exit(failures == 0 ? 0 : 1);
    }
}

internal enum SampleFormat
{
    Float32,
    Pcm16,
    Pcm24,
    Pcm32
}

internal enum EDataFlow
{
    eRender = 0,
    eCapture = 1,
    eAll = 2
}

internal enum ERole
{
    eConsole = 0,
    eMultimedia = 1,
    eCommunications = 2
}

[Flags]
internal enum ClsCtx : uint
{
    CLSCTX_INPROC_SERVER = 0x1,
    CLSCTX_INPROC_HANDLER = 0x2,
    CLSCTX_LOCAL_SERVER = 0x4,
    CLSCTX_REMOTE_SERVER = 0x10,
    CLSCTX_ALL = CLSCTX_INPROC_SERVER | CLSCTX_INPROC_HANDLER | CLSCTX_LOCAL_SERVER | CLSCTX_REMOTE_SERVER
}

internal enum AudioClientShareMode
{
    Shared = 0,
    Exclusive = 1
}

[Flags]
internal enum AudioClientStreamFlags : uint
{
    Loopback = 0x00020000
}

[Flags]
internal enum AudioClientBufferFlags : uint
{
    None = 0x0,
    DataDiscontinuity = 0x1,
    Silent = 0x2,
    TimestampError = 0x4
}

internal static class WaveFormatTags
{
    public const ushort Pcm = 0x0001;
    public const ushort IeeeFloat = 0x0003;
    public const ushort Extensible = 0xFFFE;
}

[StructLayout(LayoutKind.Sequential, Pack = 2)]
internal struct WaveFormatEx
{
    public ushort wFormatTag;
    public ushort nChannels;
    public uint nSamplesPerSec;
    public uint nAvgBytesPerSec;
    public ushort nBlockAlign;
    public ushort wBitsPerSample;
    public ushort cbSize;
}

[StructLayout(LayoutKind.Sequential, Pack = 2)]
internal struct WaveFormatExtensible
{
    public WaveFormatEx Format;
    public ushort wValidBitsPerSample;
    public uint dwChannelMask;
    public Guid SubFormat;
}

[ComImport]
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDeviceEnumerator
{
    int EnumAudioEndpoints(EDataFlow dataFlow, int stateMask, out object devices);
    int GetDefaultAudioEndpoint(EDataFlow dataFlow, ERole role, out IMMDevice endpoint);
    int GetDevice(string id, out IMMDevice device);
    int RegisterEndpointNotificationCallback(IntPtr client);
    int UnregisterEndpointNotificationCallback(IntPtr client);
}

[ComImport]
[Guid("D666063F-1587-4E43-81F1-B948E807363F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDevice
{
    int Activate(ref Guid iid, ClsCtx clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
    int OpenPropertyStore(int stgmAccess, out IntPtr properties);
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    int GetState(out int state);
}

[ComImport]
[Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioClient
{
    int Initialize(
        AudioClientShareMode shareMode,
        AudioClientStreamFlags streamFlags,
        long bufferDuration,
        long periodicity,
        IntPtr format,
        IntPtr audioSessionGuid);

    int GetBufferSize(out uint bufferSize);
    int GetStreamLatency(out long latency);
    int GetCurrentPadding(out uint currentPadding);
    int IsFormatSupported(AudioClientShareMode shareMode, IntPtr format, out IntPtr closestMatchFormat);
    int GetMixFormat(out IntPtr deviceFormatPointer);
    int GetDevicePeriod(out long defaultDevicePeriod, out long minimumDevicePeriod);
    int Start();
    int Stop();
    int Reset();
    int SetEventHandle(IntPtr eventHandle);
    int GetService(ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object service);
}

[ComImport]
[Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioCaptureClient
{
    int GetBuffer(
        out IntPtr data,
        out uint numFramesToRead,
        out AudioClientBufferFlags flags,
        out ulong devicePosition,
        out ulong qpcPosition);

    int ReleaseBuffer(uint numFramesRead);
    int GetNextPacketSize(out uint numFramesInNextPacket);
}

internal static class WallpaperColorExtractor
{
    private static string? _lastWallpaperKey = null;
    private static List<string>? _lastColors = null;

    public static List<string>? GetWallpaperColors()
    {
        try
        {
            string? wallpaperPath = Registry.GetValue(@"HKEY_CURRENT_USER\Control Panel\Desktop", "Wallpaper", null) as string;
            
            if (string.IsNullOrEmpty(wallpaperPath) || !File.Exists(wallpaperPath))
            {
                return null;
            }

            var fileInfo = new FileInfo(wallpaperPath);
            string cacheKey = $"{wallpaperPath}|{fileInfo.LastWriteTimeUtc.Ticks}|{fileInfo.Length}";
            if (cacheKey == _lastWallpaperKey && _lastColors != null)
            {
                return _lastColors;
            }

            var colors = ExtractColors(wallpaperPath);
            if (colors != null && colors.Count == 3)
            {
                _lastWallpaperKey = cacheKey;
                _lastColors = colors;
                return colors;
            }
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[WallpaperColorExtractor] Error: {ex.Message}");
        }

        return null;
    }

    private static List<string>? ExtractColors(string path)
    {
        try
        {
            using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            using var originalBitmap = new Bitmap(stream);
            using var resizedBitmap = new Bitmap(32, 32);
            
            using (var g = Graphics.FromImage(resizedBitmap))
            {
                g.InterpolationMode = InterpolationMode.HighQualityBilinear;
                g.DrawImage(originalBitmap, 0, 0, 32, 32);
            }

            var colorBuckets = new Dictionary<int, List<Color>>();
            for (int y = 0; y < resizedBitmap.Height; y++)
            {
                for (int x = 0; x < resizedBitmap.Width; x++)
                {
                    Color pixel = resizedBitmap.GetPixel(x, y);
                    // Quantize R, G, B to 4 bits each (16 levels)
                    int qr = pixel.R / 16;
                    int qg = pixel.G / 16;
                    int qb = pixel.B / 16;
                    int bucketKey = (qr << 8) | (qg << 4) | qb;

                    if (!colorBuckets.ContainsKey(bucketKey))
                    {
                        colorBuckets[bucketKey] = new List<Color>();
                    }
                    colorBuckets[bucketKey].Add(pixel);
                }
            }

            var sortedBuckets = colorBuckets.OrderByDescending(kvp => kvp.Value.Count).ToList();
            var distinctColors = new List<Color>();

            foreach (var bucket in sortedBuckets)
            {
                // Calculate average color of the bucket
                long totalR = 0, totalG = 0, totalB = 0;
                foreach (var c in bucket.Value)
                {
                    totalR += c.R;
                    totalG += c.G;
                    totalB += c.B;
                }
                int count = bucket.Value.Count;
                var avgColor = Color.FromArgb((int)(totalR / count), (int)(totalG / count), (int)(totalB / count));

                // Check if distinct enough from already selected colors
                bool isDistinct = true;
                foreach (var selected in distinctColors)
                {
                    double dist = ColorDistance(avgColor, selected);
                    if (dist < 45.0) // Threshold for color difference
                    {
                        isDistinct = false;
                        break;
                    }
                }

                if (isDistinct)
                {
                    distinctColors.Add(avgColor);
                    if (distinctColors.Count == 3)
                    {
                        break;
                    }
                }
            }

            // If we didn't find 3 distinct colors, lower the threshold and try again
            if (distinctColors.Count < 3)
            {
                foreach (var bucket in sortedBuckets)
                {
                    long totalR = 0, totalG = 0, totalB = 0;
                    foreach (var c in bucket.Value)
                    {
                        totalR += c.R;
                        totalG += c.G;
                        totalB += c.B;
                    }
                    int count = bucket.Value.Count;
                    var avgColor = Color.FromArgb((int)(totalR / count), (int)(totalG / count), (int)(totalB / count));

                    bool alreadyAdded = distinctColors.Any(c => ColorDistance(c, avgColor) < 5.0);
                    if (!alreadyAdded)
                    {
                        distinctColors.Add(avgColor);
                        if (distinctColors.Count == 3)
                        {
                            break;
                        }
                    }
                }
            }

            // If still fewer than 3, pad with variations of the first color, or a default fallback
            if (distinctColors.Count == 0)
            {
                distinctColors.Add(Color.FromArgb(79, 172, 254)); // #4facfe
            }

            while (distinctColors.Count < 3)
            {
                var baseColor = distinctColors[0];
                if (distinctColors.Count == 1)
                {
                    // Create a lighter variant
                    distinctColors.Add(ShiftColor(baseColor, 0.2));
                }
                else if (distinctColors.Count == 2)
                {
                    // Create a darker variant
                    distinctColors.Add(ShiftColor(baseColor, -0.2));
                }
            }

            return distinctColors.Select(c => $"#{c.R:X2}{c.G:X2}{c.B:X2}").ToList();
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"[WallpaperColorExtractor] ExtractColors failed: {ex.Message}");
        }

        return null;
    }

    private static double ColorDistance(Color c1, Color c2)
    {
        int dr = c1.R - c2.R;
        int dg = c1.G - c2.G;
        int db = c1.B - c2.B;
        return Math.Sqrt(dr * dr + dg * dg + db * db);
    }

    private static Color ShiftColor(Color c, double amount)
    {
        int r = clamp((int)(c.R + amount * 255));
        int g = clamp((int)(c.G + amount * 255));
        int b = clamp((int)(c.B + amount * 255));
        return Color.FromArgb(r, g, b);
    }

    private static int clamp(int val)
    {
        return Math.Max(0, Math.Min(255, val));
    }
}

