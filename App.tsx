import React, { useEffect, useState } from 'react';
import {
  Alert,
  DeviceEventEmitter,
  Linking,
  NativeModules,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

const { GtaSetupModule } = NativeModules;

const SERVER_IP = '188.165.192.24';
const SERVER_PORT = 3505;
const FILES_7Z_URL =
  'https://github.com/muhammadalihishamih-hub/SAMP-Mobile-Launcher-RN/releases/download/v1.0/files.7z';
const DISCORD_URL = 'https://discord.gg/CtTFZhwak';
const WHITELIST_URL = 'https://egrp-bot.onrender.com/whitelist';

type Tab = 'HOME' | 'SERVERS' | 'SETTINGS';

export const App = () => {
  const [tab, setTab] = useState<Tab>('HOME');
  const [playerName, setPlayerName] = useState('Fazal_Qureshi');
  const [installed, setInstalled] = useState(false);
  const [online, setOnline] = useState(false);
  const [players, setPlayers] = useState(0);
  const [maxPlayers, setMaxPlayers] = useState(30);

  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [progress, setProgress] = useState(0);
  const [detail, setDetail] = useState('');

  // Settings
  const [fps, setFps] = useState(60);
  const [fontSize, setFontSize] = useState(26);
  const [maxLines, setMaxLines] = useState(8);
  const [showFps, setShowFps] = useState(true);
  const [sysKb, setSysKb] = useState(true);
  const [timestamp, setTimestamp] = useState(true);
  const [autoAim, setAutoAim] = useState(false);

  const refreshStatus = async () => {
    try {
      const ok = await GtaSetupModule.isGameFilesInstalled();
      setInstalled(!!ok);
      const res = await GtaSetupModule.queryServer(SERVER_IP, SERVER_PORT);
      setOnline(!!res?.online);
      setPlayers(res?.players ?? 0);
      setMaxPlayers(res?.maxPlayers ?? 30);
    } catch {}
  };

  useEffect(() => {
    (async () => {
      try {
        const raw = await GtaSetupModule.loadConfig();
        const cfg = JSON.parse(raw || '{}');
        if (cfg.playerName) setPlayerName(cfg.playerName);
        if (cfg.fps) setFps(cfg.fps);
        if (cfg.fontSize) setFontSize(cfg.fontSize);
        if (cfg.maxLines) setMaxLines(cfg.maxLines);
        if (typeof cfg.showFps === 'boolean') setShowFps(cfg.showFps);
        if (typeof cfg.sysKb === 'boolean') setSysKb(cfg.sysKb);
        if (typeof cfg.timestamp === 'boolean') setTimestamp(cfg.timestamp);
        if (typeof cfg.autoAim === 'boolean') setAutoAim(cfg.autoAim);
      } catch {}
      refreshStatus();
    })();

    const sub = DeviceEventEmitter.addListener('EgrpProgress', ev => {
      setStage(ev.stage || '');
      setProgress(ev.percent || 0);
      setDetail(ev.detail || '');
    });
    return () => sub.remove();
  }, []);

  const saveAllSettings = async (silent = false) => {
    await GtaSetupModule.saveConfig(
      JSON.stringify({
        playerName,
        fps,
        fontSize,
        maxLines,
        showFps,
        sysKb,
        timestamp,
        autoAim,
      }),
    );
    await GtaSetupModule.writeSettingsIni(
      playerName.trim() || 'EGRP_Player',
      SERVER_IP,
      SERVER_PORT,
      fps,
      fontSize,
      maxLines,
      timestamp,
      showFps,
      sysKb,
      autoAim,
    );
    if (!silent) Alert.alert('Saved', 'EGRP settings saved!');
  };

  const installFiles = async () => {
    if (busy) return;
    setBusy(true);
    setStage('download');
    setProgress(0);
    setDetail('Starting download...');
    try {
      await GtaSetupModule.downloadAndExtract7z(FILES_7Z_URL);
      setInstalled(true);
      Alert.alert('Ready!', 'Game files installed. Tap PLAY NOW!');
    } catch (e: any) {
      Alert.alert('Download Error', String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  const handlePlay = async () => {
    if (!playerName.trim() || playerName.trim().length < 3) {
      Alert.alert('RP Name Required', 'Please enter a valid RP name (e.g. Fazal_Qureshi).');
      return;
    }
    if (!installed) {
      await installFiles();
      return;
    }
    await saveAllSettings(true);
    await GtaSetupModule.startGame();
  };

  return (
    <View style={s.root}>
      <StatusBar hidden />

      {/* Top Cyber Header */}
      <View style={s.header}>
        <View style={s.brandRow}>
          <View style={s.brandBadge}>
            <Text style={s.brandBadgeText}>EGRP</Text>
          </View>
          <View>
            <Text style={s.brandTitle}>EMERALD GRAND ROLEPLAY</Text>
            <Text style={s.brandSub}>CYBER LAUNCHER • {SERVER_IP}:{SERVER_PORT}</Text>
          </View>
        </View>

        <View style={s.statusPill}>
          <View style={[s.dot, { backgroundColor: online ? '#00E676' : '#FF5252' }]} />
          <Text style={s.statusPillText}>
            {online ? `ONLINE • ${players}/${maxPlayers}` : 'OFFLINE'}
          </Text>
        </View>
      </View>

      {/* Main Content */}
      <ScrollView style={s.body} contentContainerStyle={s.bodyContent}>
        {tab === 'HOME' && (
          <View style={s.homeGrid}>
            {/* Left: Player + Play Hero */}
            <View style={s.heroCard}>
              <Text style={s.cardLabel}>PLAYER PROFILE (RP NAME)</Text>
              <TextInput
                value={playerName}
                onChangeText={setPlayerName}
                placeholder="FirstName_LastName"
                placeholderTextColor="#5C7A6B"
                style={s.nameInput}
                autoCapitalize="none"
              />

              {busy ? (
                <View style={s.progressBox}>
                  <Text style={s.progressTitle}>
                    {stage === 'extract' ? 'EXTRACTING GAME ASSETS...' : `DOWNLOADING FILES (${progress}%)`}
                  </Text>
                  <View style={s.progressTrack}>
                    <View style={[s.progressFill, { width: `${Math.max(5, progress)}%` }]} />
                  </View>
                  <Text style={s.progressSub}>{detail}</Text>
                </View>
              ) : (
                <TouchableOpacity style={s.playBtn} onPress={handlePlay} activeOpacity={0.85}>
                  <Text style={s.playBtnText}>
                    {installed ? '▶  PLAY NOW (NO IP NEEDED)' : '⬇  INSTALL GAME FILES & PLAY (389 MB)'}
                  </Text>
                </TouchableOpacity>
              )}

              <Text style={s.helperText}>
                {installed
                  ? '✅ Game cache ready • Auto-connects directly to Emerald Grand RP'
                  : '📦 One-time setup: downloads & extracts EGRP assets automatically'}
              </Text>
            </View>

            {/* Right: Quick Connect */}
            <View style={s.sideCard}>
              <Text style={s.cardLabel}>QUICK CONNECT</Text>
              <TouchableOpacity style={s.quickBtn} onPress={() => Linking.openURL(WHITELIST_URL)}>
                <Text style={s.quickBtnText}>📝  WHITELIST APPLY</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.quickBtn} onPress={() => Linking.openURL(DISCORD_URL)}>
                <Text style={s.quickBtnText}>💬  JOIN DISCORD</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.quickBtn} onPress={refreshStatus}>
                <Text style={s.quickBtnText}>🔄  REFRESH SERVER</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.quickBtnWarn} onPress={installFiles}>
                <Text style={s.quickBtnWarnText}>📦  REINSTALL ASSETS</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {tab === 'SERVERS' && (
          <View style={s.serverList}>
            <View style={s.serverRow}>
              <View>
                <Text style={s.serverName}>EMERALD GRAND ROLEPLAY [EGRP]</Text>
                <Text style={s.serverMeta}>{SERVER_IP}:{SERVER_PORT}  •  Mode: Android  •  Roleplay</Text>
              </View>
              <View style={s.serverRight}>
                <View style={s.countChip}>
                  <Text style={s.countChipText}>{players}/{maxPlayers}</Text>
                </View>
                <TouchableOpacity style={s.serverPlayBtn} onPress={handlePlay}>
                  <Text style={s.serverPlayText}>PLAY</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {tab === 'SETTINGS' && (
          <View style={s.settingsWrap}>
            <View style={s.settingRow}>
              <Text style={s.settingTitle}>FPS Limit</Text>
              <View style={s.segRow}>
                {[30, 60, 90, 120].map(v => (
                  <TouchableOpacity
                    key={v}
                    style={[s.segBtn, fps === v && s.segBtnActive]}
                    onPress={() => setFps(v)}>
                    <Text style={[s.segText, fps === v && s.segTextActive]}>{v}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={s.settingRow}>
              <Text style={s.settingTitle}>Chat Font Size</Text>
              <View style={s.segRow}>
                {[20, 26, 32, 38].map(v => (
                  <TouchableOpacity
                    key={v}
                    style={[s.segBtn, fontSize === v && s.segBtnActive]}
                    onPress={() => setFontSize(v)}>
                    <Text style={[s.segText, fontSize === v && s.segTextActive]}>{v}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={s.settingRow}>
              <Text style={s.settingTitle}>Chat Max Lines</Text>
              <View style={s.segRow}>
                {[6, 8, 10, 15].map(v => (
                  <TouchableOpacity
                    key={v}
                    style={[s.segBtn, maxLines === v && s.segBtnActive]}
                    onPress={() => setMaxLines(v)}>
                    <Text style={[s.segText, maxLines === v && s.segTextActive]}>{v}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={s.settingRow}>
              <Text style={s.settingTitle}>Show FPS Counter</Text>
              <Switch value={showFps} onValueChange={setShowFps} trackColor={{ true: '#00C853', false: '#1E352B' }} />
            </View>

            <View style={s.settingRow}>
              <Text style={s.settingTitle}>System Keyboard</Text>
              <Switch value={sysKb} onValueChange={setSysKb} trackColor={{ true: '#00C853', false: '#1E352B' }} />
            </View>

            <View style={s.settingRow}>
              <Text style={s.settingTitle}>Date / Time in Chat</Text>
              <Switch value={timestamp} onValueChange={setTimestamp} trackColor={{ true: '#00C853', false: '#1E352B' }} />
            </View>

            <View style={s.settingRow}>
              <Text style={s.settingTitle}>Auto Aim</Text>
              <Switch value={autoAim} onValueChange={setAutoAim} trackColor={{ true: '#00C853', false: '#1E352B' }} />
            </View>

            <TouchableOpacity style={s.saveBtn} onPress={() => saveAllSettings(false)}>
              <Text style={s.saveBtnText}>💾  SAVE SETTINGS</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Bottom Cyber Dock */}
      <View style={s.dock}>
        {(['HOME', 'SERVERS', 'SETTINGS'] as Tab[]).map(t => (
          <TouchableOpacity
            key={t}
            style={[s.dockBtn, tab === t && s.dockBtnActive]}
            onPress={() => setTab(t)}>
            <Text style={[s.dockText, tab === t && s.dockTextActive]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#050F0B' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#123526',
    backgroundColor: '#081812',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandBadge: {
    backgroundColor: '#00E676',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  brandBadgeText: { color: '#03120A', fontWeight: '900', fontSize: 13 },
  brandTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 16, letterSpacing: 1 },
  brandSub: { color: '#6FA88C', fontSize: 11, fontWeight: '600' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0E261C',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1B4332',
    gap: 8,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  statusPillText: { color: '#D8F3DC', fontWeight: '700', fontSize: 12 },
  body: { flex: 1 },
  bodyContent: { padding: 18 },
  homeGrid: { flexDirection: 'row', gap: 16 },
  heroCard: {
    flex: 1.4,
    backgroundColor: '#0A1C15',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#173E2D',
  },
  sideCard: {
    flex: 1,
    backgroundColor: '#0A1C15',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#173E2D',
    gap: 10,
  },
  cardLabel: { color: '#74C69D', fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 8 },
  nameInput: {
    backgroundColor: '#05100C',
    color: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E4D38',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 14,
  },
  playBtn: {
    backgroundColor: '#00E676',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  playBtnText: { color: '#03150B', fontWeight: '900', fontSize: 15, letterSpacing: 0.5 },
  helperText: { color: '#8BB8A2', fontSize: 11, marginTop: 10 },
  progressBox: { backgroundColor: '#05100C', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#1E4D38' },
  progressTitle: { color: '#00E676', fontWeight: '800', fontSize: 12, marginBottom: 8 },
  progressTrack: { height: 10, backgroundColor: '#122920', borderRadius: 6, overflow: 'hidden' },
  progressFill: { height: 10, backgroundColor: '#00E676' },
  progressSub: { color: '#95B8A8', fontSize: 11, marginTop: 6 },
  quickBtn: {
    backgroundColor: '#10291F',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#1C4735',
  },
  quickBtnText: { color: '#E8F5E9', fontWeight: '700', fontSize: 13 },
  quickBtnWarn: {
    backgroundColor: '#1F1B0D',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#524315',
  },
  quickBtnWarnText: { color: '#FFD54F', fontWeight: '700', fontSize: 13 },
  serverList: { gap: 12 },
  serverRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0A1C15',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1B4332',
  },
  serverName: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  serverMeta: { color: '#8BB8A2', fontSize: 12, marginTop: 4 },
  serverRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  countChip: { backgroundColor: '#102A1F', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  countChipText: { color: '#00E676', fontWeight: '800', fontSize: 13 },
  serverPlayBtn: { backgroundColor: '#00E676', paddingHorizontal: 22, paddingVertical: 10, borderRadius: 10 },
  serverPlayText: { color: '#03150B', fontWeight: '900', fontSize: 14 },
  settingsWrap: { gap: 10 },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0A1C15',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#173E2D',
  },
  settingTitle: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    backgroundColor: '#05100C',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1E4D38',
  },
  segBtnActive: { backgroundColor: '#00E676', borderColor: '#00E676' },
  segText: { color: '#95B8A8', fontWeight: '700', fontSize: 12 },
  segTextActive: { color: '#03150B' },
  saveBtn: {
    backgroundColor: '#00E676',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: { color: '#03150B', fontWeight: '900', fontSize: 14 },
  dock: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 10,
    backgroundColor: '#081812',
    borderTopWidth: 1,
    borderTopColor: '#123526',
  },
  dockBtn: { paddingHorizontal: 22, paddingVertical: 8, borderRadius: 20, backgroundColor: '#0E241B' },
  dockBtnActive: { backgroundColor: '#00E676' },
  dockText: { color: '#8BB8A2', fontWeight: '800', fontSize: 12 },
  dockTextActive: { color: '#03150B' },
});

export default App;
