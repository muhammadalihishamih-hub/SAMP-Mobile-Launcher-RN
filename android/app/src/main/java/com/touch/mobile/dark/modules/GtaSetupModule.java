package com.touch.mobile.dark.modules;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.touch.mobile.dark.MainGTA;

import org.apache.commons.compress.archivers.sevenz.SevenZArchiveEntry;
import org.apache.commons.compress.archivers.sevenz.SevenZFile;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileWriter;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

public class GtaSetupModule extends ReactContextBaseJavaModule {

    private final ReactApplicationContext context;
    private static final String PREFS = "egrp_prefs";

    public GtaSetupModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.context = reactContext;
    }

    @NonNull
    @Override
    public String getName() {
        return "GtaSetupModule";
    }

    private void emitProgress(String stage, int percent, String detail) {
        try {
            WritableMap map = Arguments.createMap();
            map.putString("stage", stage);
            map.putInt("percent", percent);
            map.putString("detail", detail);
            context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                    .emit("EgrpProgress", map);
        } catch (Exception ignored) {}
    }

    @ReactMethod
    public void isGameFilesInstalled(Promise promise) {
        try {
            File ext = context.getExternalFilesDir(null);
            if (ext == null) {
                promise.resolve(false);
                return;
            }
            File texdb = new File(ext, "texdb");
            File data = new File(ext, "data");
            promise.resolve((texdb.exists() && texdb.isDirectory()) || (data.exists() && data.isDirectory()));
        } catch (Exception e) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void saveConfig(String json, Promise promise) {
        try {
            SharedPreferences sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            sp.edit().putString("cfg", json).apply();
            promise.resolve(true);
        } catch (Exception e) {
            promise.reject("ERR", e);
        }
    }

    @ReactMethod
    public void loadConfig(Promise promise) {
        try {
            SharedPreferences sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            promise.resolve(sp.getString("cfg", "{}"));
        } catch (Exception e) {
            promise.resolve("{}");
        }
    }

    @ReactMethod
    public void queryServer(String ip, int port, Promise promise) {
        new Thread(() -> {
            try {
                InetAddress addr = InetAddress.getByName(ip);
                byte[] ipBytes = addr.getAddress();
                ByteBuffer buf = ByteBuffer.allocate(11).order(ByteOrder.LITTLE_ENDIAN);
                buf.put(new byte[]{'S', 'A', 'M', 'P'});
                buf.put(ipBytes);
                buf.putShort((short) port);
                buf.put((byte) 'i');
                byte[] pkt = buf.array();

                DatagramSocket sock = new DatagramSocket();
                sock.setSoTimeout(3000);
                sock.send(new DatagramPacket(pkt, pkt.length, addr, port));

                byte[] resp = new byte[2048];
                DatagramPacket rp = new DatagramPacket(resp, resp.length);
                sock.receive(rp);
                sock.close();

                ByteBuffer rb = ByteBuffer.wrap(resp, 0, rp.getLength()).order(ByteOrder.LITTLE_ENDIAN);
                rb.position(12);
                int players = rb.getShort() & 0xFFFF;
                int maxPlayers = rb.getShort() & 0xFFFF;

                WritableMap res = Arguments.createMap();
                res.putBoolean("online", true);
                res.putInt("players", players);
                res.putInt("maxPlayers", maxPlayers);
                promise.resolve(res);
            } catch (Exception e) {
                WritableMap res = Arguments.createMap();
                res.putBoolean("online", false);
                res.putInt("players", 0);
                res.putInt("maxPlayers", 30);
                promise.resolve(res);
            }
        }).start();
    }

    @ReactMethod
    public void downloadAndExtract7z(String urlStr, Promise promise) {
        new Thread(() -> {
            File tmp7z = new File(context.getCacheDir(), "egrp_files.7z");
            try {
                File extDir = context.getExternalFilesDir(null);
                if (extDir == null) {
                    promise.reject("ERR", "External storage unavailable");
                    return;
                }
                if (!extDir.exists()) extDir.mkdirs();

                emitProgress("download", 0, "Connecting to EGRP CDN...");
                HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.connect();

                long total = conn.getContentLengthLong();
                long downloaded = 0;
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(tmp7z)) {
                    byte[] buf = new byte[32768];
                    int n;
                    int lastPct = -1;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        downloaded += n;
                        if (total > 0) {
                            int pct = (int) ((downloaded * 100L) / total);
                            if (pct != lastPct) {
                                lastPct = pct;
                                emitProgress("download", pct, (downloaded / (1024 * 1024)) + " MB / " + (total / (1024 * 1024)) + " MB");
                            }
                        }
                    }
                }

                emitProgress("extract", 0, "Extracting game assets...");
                try (SevenZFile sevenZ = new SevenZFile(tmp7z)) {
                    SevenZArchiveEntry entry;
                    int count = 0;
                    byte[] buf = new byte[32768];
                    while ((entry = sevenZ.getNextEntry()) != null) {
                        String name = entry.getName().replace("\\", "/");
                        if (name.startsWith("files/")) name = name.substring(6);
                        if (name.isEmpty()) continue;

                        File outFile = new File(extDir, name);
                        if (entry.isDirectory()) {
                            if (!outFile.exists()) outFile.mkdirs();
                            continue;
                        }
                        File parent = outFile.getParentFile();
                        if (parent != null && !parent.exists()) parent.mkdirs();

                        try (FileOutputStream fos = new FileOutputStream(outFile)) {
                            int len;
                            while ((len = sevenZ.read(buf, 0, buf.length)) > 0) {
                                fos.write(buf, 0, len);
                            }
                        }
                        count++;
                        if (count % 25 == 0) {
                            emitProgress("extract", 50, "Extracted " + count + " files...");
                        }
                    }
                }
                if (tmp7z.exists()) tmp7z.delete();
                emitProgress("done", 100, "Ready to play!");
                promise.resolve(true);
            } catch (Exception e) {
                if (tmp7z.exists()) tmp7z.delete();
                promise.reject("DOWNLOAD_ERR", e.getMessage(), e);
            }
        }).start();
    }

    @ReactMethod
    public void writeSettingsIni(String playerName, String host, int port, int fps, int fontSize, int maxLines, boolean timestamp, boolean showFps, boolean sysKb, boolean autoAim, Promise promise) {
        try {
            File extDir = context.getExternalFilesDir(null);
            if (extDir == null) {
                promise.reject("ERR", "External dir null");
                return;
            }
            File sampDir = new File(extDir, "SAMP");
            if (!sampDir.exists()) sampDir.mkdirs();

            File ini = new File(sampDir, "settings.ini");
            StringBuilder sb = new StringBuilder();
            sb.append("[client]\n");
            sb.append("name = ").append(playerName).append("\n");
            sb.append("host = ").append(host).append("\n");
            sb.append("port = ").append(port).append("\n");
            sb.append("password = \n\n");
            sb.append("[debug]\n");
            sb.append("debug = 0\n");
            sb.append("online = 1\n\n");
            sb.append("[gui]\n");
            sb.append("Font = Arial.ttf\n");
            sb.append("FontSize = ").append(fontSize).append("\n");
            sb.append("FontOutline = 2\n");
            sb.append("ChatPosX = 325\n");
            sb.append("ChatPosY = -15\n");
            sb.append("ChatSizeX = 1150\n");
            sb.append("ChatSizeY = 325\n");
            sb.append("ChatMaxMessages = ").append(maxLines).append("\n");
            sb.append("fps = ").append(fps).append("\n");
            sb.append("timestamp = ").append(timestamp ? 1 : 0).append("\n");
            sb.append("showfps = ").append(showFps ? 1 : 0).append("\n");
            sb.append("androidkeyboard = ").append(sysKb ? 1 : 0).append("\n");
            sb.append("autoaim = ").append(autoAim ? 1 : 0).append("\n");

            try (FileWriter fw = new FileWriter(ini, false)) {
                fw.write(sb.toString());
            }
            promise.resolve(true);
        } catch (Exception e) {
            promise.reject("INI_ERR", e);
        }
    }

    @ReactMethod
    public void startGame(Promise promise) {
        try {
            Activity activity = getCurrentActivity();
            Intent intent = new Intent(context, MainGTA.class);
            if (activity != null) {
                intent.putExtras(activity.getIntent());
            }
            intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            if (activity != null) {
                activity.finish();
            }
            promise.resolve(true);
        } catch (Exception e) {
            promise.reject("Error", e);
        }
    }
}
