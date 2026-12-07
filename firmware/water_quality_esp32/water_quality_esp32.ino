/*
 * ==========================================================================
 *  SISTEM MONITORING KUALITAS AIR BERBASIS IoT  -  ESP32  (Arduino IDE)
 * ==========================================================================
 *  Cara pakai:
 *   1. Isi bagian "1. PENGATURAN YANG WAJIB DIISI" di bawah.
 *   2. Arduino IDE -> Board: "ESP32 Dev Module" (ESP32 core 3.x).
 *   3. Library (Library Manager): ArduinoJson (versi 7.x), OneWire,
 *      DallasTemperature (by Miles Burton).
 *   4. Upload, lalu buka Serial Monitor 115200.
 *
 *  Status ONLINE/OFFLINE di website:
 *   - ESP32 mengirim HEARTBEAT tiap 5 detik ("aku masih menyala").
 *   - Data sensor dikirim tiap 10 detik (sekaligus berfungsi sebagai heartbeat).
 *   - Server menandai ESP32 OFFLINE bila tidak ada kabar > 20 detik.
 *   - Heartbeat tetap dikirim walau sensor bermasalah, jadi website tahu
 *     ESP32 masih hidup dan menampilkan sensor mana yang gangguan.
 *
 *  PENTING (keamanan): jangan bagikan file ini setelah diisi rahasia
 *  (WiFi & API Key). Di GitHub, jangan di-commit.
 * ==========================================================================
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <ArduinoJson.h>
#include <OneWire.h>
#include <DallasTemperature.h>

// ==========================================
// 1. PENGATURAN YANG WAJIB DIISI
// ==========================================
#define WIFI_SSID       "UIN SAIZU KAMPUS 2"
#define WIFI_PASSWORD   "uinsaizu#pbg"

// Domain Vercel saja: tanpa https:// dan tanpa slash di akhir.
#define SERVER_HOST     "monitoresp32.vercel.app"
#define USE_HTTPS       1          // 1 = Vercel (HTTPS 443). 0 = server lokal HTTP
#define SERVER_PORT     3000       // dipakai hanya bila USE_HTTPS 0

// Harus sama dengan device_code di tabel devices dan API Key dari
// "node backend/scripts/register-device-key.js ESP32-01"
#define DEVICE_CODE     "ESP32-01"
#define DEVICE_API_KEY  "sb_publishable_OqyZFukqL8sZHT930WfyHQ_KG0xirb6"

// ==========================================
// 2. PEMETAAN PIN ESP32 (sensor analog WAJIB di ADC1: GPIO 32-39)
// ==========================================
const int PIN_PH        = 34;
const int PIN_KEKERUHAN = 32;
const int PIN_DS18B20   = 27;      // butuh resistor pull-up 4,7 kOhm ke 3V3
const int PIN_BUZZER    = 25;
const int PIN_LED       = 26;

// ==========================================
// 3. KALIBRASI SENSOR
// ==========================================
float PH_KEMIRINGAN = -5.70;
float PH_OFFSET     = 21.34;

float TEGANGAN_KEKERUHAN_NOL = 2.80;
float KEKERUHAN_FAKTOR       = 1000.0;


// ==========================================
// 4. BATAS KUALITAS AIR (untuk LED & buzzer lokal)
// ==========================================
const float PH_MIN             = 6.5;
const float PH_MAX             = 8.5;
const float KEKERUHAN_MAKSIMAL = 5.0;
const float SUHU_MAKSIMAL      = 30.0;

// ==========================================
// 5. PENGATURAN WAKTU
// ==========================================
const int JUMLAH_SAMPEL = 15;                          // sampel ADC per pembacaan (maks 40)

const unsigned long INTERVAL_DATA_MS      = 10000;     // kirim data sensor
const unsigned long INTERVAL_HEARTBEAT_MS = 5000;      // kirim "aku menyala"
const unsigned long INTERVAL_KEDIP_MS     = 500;
const unsigned long INTERVAL_COBA_WIFI_MS = 10000;     // jeda antar percobaan sambung ulang WiFi

const unsigned long WIFI_AWAL_TIMEOUT_MS  = 15000;     // tunggu WiFi saat booting
const unsigned long HTTP_TIMEOUT_MS       = 8000;      // Vercel cold start bisa beberapa detik

// ==========================================
// 6. OBJEK & VARIABEL
// ==========================================
OneWire oneWire(PIN_DS18B20);
DallasTemperature sensorSuhu(&oneWire);

#if USE_HTTPS
WiFiClientSecure klienJaringan;
#else
WiFiClient klienJaringan;
#endif

float nilaiPH = 0;
float nilaiKekeruhan = 0;
float suhuAir = 25.0;

bool phTerdeteksi = true;
bool kekeruhanTerdeteksi = true;
bool suhuTerdeteksi = true;

String gangguanSensor = "";
String kualitas = "SESUAI RENTANG";
String daftarMasalah = "";
bool adaMasalah = false;

unsigned long waktuDataTerakhir = 0;
unsigned long waktuHeartbeatTerakhir = 0;
unsigned long waktuKedipTerakhir = 0;
unsigned long waktuCobaWiFi = 0;
unsigned long hitunganUpdate = 0;

bool statusIndikator = false;
bool wifiSebelumnya = false;
bool serverSebelumnya = false;     // untuk mencatat perubahan online/offline di Serial

// ==========================================
// 7. MEMBACA TEGANGAN SENSOR (rata-rata tengah: buang nilai ekstrem)
// ==========================================
float bacaTegangan(int pin) {
  int n = JUMLAH_SAMPEL > 40 ? 40 : JUMLAH_SAMPEL;
  int nilai[40];

  for (int i = 0; i < n; i++) {
    nilai[i] = analogRead(pin);
    delay(4);
  }

  // urutkan (insertion sort, n kecil)
  for (int i = 1; i < n; i++) {
    int kunci = nilai[i];
    int j = i - 1;
    while (j >= 0 && nilai[j] > kunci) {
      nilai[j + 1] = nilai[j];
      j--;
    }
    nilai[j + 1] = kunci;
  }

  int awal = n / 5;            // buang 20% terendah
  int akhir = n - awal;        // dan 20% tertinggi
  long total = 0;
  for (int i = awal; i < akhir; i++) total += nilai[i];

  float rata = (float)total / (akhir - awal);
  return rata * (3.3 / 4095.0);
}

// ==========================================
// 9. WIFI (tidak memblokir loop)
// ==========================================
void mulaiWiFi() {
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  waktuCobaWiFi = millis();
}

// Dipanggil terus-menerus dari loop(): sambung ulang otomatis bila WiFi putus.
void jagaWiFi() {
  bool terhubung = (WiFi.status() == WL_CONNECTED);

  if (terhubung != wifiSebelumnya) {
    wifiSebelumnya = terhubung;
    Serial.println();
    if (terhubung) {
      Serial.print("WiFi terhubung. IP: ");
      Serial.print(WiFi.localIP());
      Serial.print("  RSSI: ");
      Serial.print(WiFi.RSSI());
      Serial.println(" dBm");
    } else {
      Serial.println("WiFi TERPUTUS. Mencoba menyambung ulang...");
      serverSebelumnya = false;
    }
  }

  if (!terhubung && millis() - waktuCobaWiFi >= INTERVAL_COBA_WIFI_MS) {
    mulaiWiFi();
  }
}

// ==========================================
// 10. MEMBACA SELURUH SENSOR
// ==========================================
void bacaSemuaSensor() {
  gangguanSensor = "";

  // Sensor suhu
  sensorSuhu.requestTemperatures();
  float suhu = sensorSuhu.getTempCByIndex(0);

  if (suhu == DEVICE_DISCONNECTED_C || suhu < -55.0 || suhu > 125.0 || suhu == 85.0) {
    suhuTerdeteksi = false;
    gangguanSensor += "Sensor suhu tidak terdeteksi; ";
  } else {
    suhuTerdeteksi = true;
    suhuAir = suhu;
  }

  // Sensor pH
  float teganganPH = bacaTegangan(PIN_PH);

  if (teganganPH < 0.05 || teganganPH > 3.25) {
    phTerdeteksi = false;
    nilaiPH = 0;
    gangguanSensor += "Sensor pH tidak terdeteksi; ";
  } else {
    phTerdeteksi = true;
    nilaiPH = (PH_KEMIRINGAN * teganganPH) + PH_OFFSET;
  }

  // Sensor kekeruhan
  float teganganKeruh = bacaTegangan(PIN_KEKERUHAN);

  if (teganganKeruh < 0.05 || teganganKeruh > 3.25) {
    kekeruhanTerdeteksi = false;
    nilaiKekeruhan = 0;
    gangguanSensor += "Sensor kekeruhan tidak terdeteksi; ";
  } else {
    kekeruhanTerdeteksi = true;
    nilaiKekeruhan = KEKERUHAN_FAKTOR * (TEGANGAN_KEKERUHAN_NOL - teganganKeruh);
    if (nilaiKekeruhan < 0) nilaiKekeruhan = 0;
  }
}

// ==========================================
// 11. EVALUASI KUALITAS AIR (indikator lokal)
// ==========================================
void evaluasiKualitas() {
  adaMasalah = false;
  daftarMasalah = "";

  if (phTerdeteksi && (nilaiPH < PH_MIN || nilaiPH > PH_MAX)) {
    adaMasalah = true;
    daftarMasalah += "pH di luar rentang; ";
  }
  if (kekeruhanTerdeteksi && nilaiKekeruhan > KEKERUHAN_MAKSIMAL) {
    adaMasalah = true;
    daftarMasalah += "Kekeruhan tinggi; ";
  }
  if (suhuTerdeteksi && suhuAir > SUHU_MAKSIMAL) {
    adaMasalah = true;
    daftarMasalah += "Suhu tinggi; ";
  }
  if (gangguanSensor.length() > 0) adaMasalah = true;

  kualitas = adaMasalah ? "PERLU PEMERIKSAAN" : "SESUAI RENTANG";
}

// ==========================================
// 12. SERIAL MONITOR
// ==========================================
void tampilkanKeTerminal() {
  hitunganUpdate++;

  Serial.println();
  Serial.println("==============================================");
  Serial.printf(" MONITORING KUALITAS AIR - UPDATE #%lu\n", hitunganUpdate);
  Serial.println("==============================================");
  Serial.printf("pH Air       : %.2f\n", nilaiPH);
  Serial.printf("Kekeruhan    : %.2f NTU\n", nilaiKekeruhan);
  Serial.printf("Suhu Air     : %.2f C\n", suhuAir);
  Serial.println("----------------------------------------------");
  Serial.printf("Sensor pH/Keruh/Suhu : %s / %s / %s\n",
                phTerdeteksi ? "OK" : "GANGGUAN",
                kekeruhanTerdeteksi ? "OK" : "GANGGUAN",
                suhuTerdeteksi ? "OK" : "GANGGUAN");
  Serial.print("KUALITAS AIR: ");
  Serial.println(kualitas);
  if (gangguanSensor.length() > 0) { Serial.print("Gangguan: "); Serial.println(gangguanSensor); }
  if (daftarMasalah.length() > 0)  { Serial.print("Masalah : "); Serial.println(daftarMasalah); }
  Serial.println("==============================================");
}

// ==========================================
// 13. KIRIM HTTP KE SERVER
// ==========================================
// Mengirim JSON ke path API. Mengembalikan kode HTTP (negatif = gagal jaringan).
int kirimJson(const char* path, const String& body, String& respons) {
  if (WiFi.status() != WL_CONNECTED) return -100;

  for (int percobaan = 0; percobaan < 2; percobaan++) {
    HTTPClient http;
    http.setTimeout(HTTP_TIMEOUT_MS);
    http.setConnectTimeout(HTTP_TIMEOUT_MS);

#if USE_HTTPS
    klienJaringan.setInsecure();   // Pengujian. Produksi: gunakan klienJaringan.setCACert(...)
    String url = String("https://") + SERVER_HOST + path;
#else
    String url = String("http://") + SERVER_HOST + ":" + SERVER_PORT + path;
#endif

    if (!http.begin(klienJaringan, url)) return -101;

    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-API-Key", DEVICE_API_KEY);

    int kode = http.POST(body);
    respons = (kode > 0) ? http.getString() : http.errorToString(kode);
    http.end();

    if (kode > 0) return kode;

    klienJaringan.stop();          // koneksi basi -> ulangi sekali dengan koneksi baru
  }

  return -1;
}

void catatStatusServer(bool online, int kode) {
  if (online == serverSebelumnya) return;
  serverSebelumnya = online;

  Serial.println();
  if (online) {
    Serial.println(">>> TERHUBUNG ke server: website menampilkan ESP32 ONLINE.");
  } else {
    Serial.printf(">>> GAGAL menghubungi server (kode %d): website akan menampilkan OFFLINE.\n", kode);
  }
}

String ringkasGangguan() {
  String s = gangguanSensor;
  s.trim();
  if (s.endsWith(";")) s.remove(s.length() - 1);
  if (s.length() > 190) s = s.substring(0, 190);
  return s;
}

// Heartbeat: memberi tahu server "ESP32 menyala", beserta kekuatan WiFi & gangguan sensor.
bool kirimHeartbeat() {
  JsonDocument doc;
  doc["device_code"] = DEVICE_CODE;
  doc["rssi"] = WiFi.RSSI();
  doc["uptime_s"] = (long)(millis() / 1000UL);

  String gangguan = ringkasGangguan();
  if (gangguan.length() > 0) doc["fault"] = gangguan;

  String json;
  serializeJson(doc, json);

  String respons;
  int kode = kirimJson("/api/sensors/heartbeat", json, respons);

  waktuHeartbeatTerakhir = millis();
  bool ok = (kode == 200);
  catatStatusServer(ok, kode);

  if (!ok) {
    Serial.printf("Heartbeat gagal (HTTP %d): %s\n", kode, respons.c_str());
    if (kode == 401) Serial.println("  -> API Key / device_code salah. Daftarkan ulang kunci perangkat.");
    if (kode == 403) Serial.println("  -> Perangkat dinonaktifkan oleh admin di website.");
    if (kode == 404) Serial.println("  -> Endpoint tidak ditemukan: pastikan backend terbaru sudah di-deploy ke Vercel.");
    if (kode == 500) Serial.println("  -> Server error: pastikan file database/migration_device_status.sql sudah dijalankan di Supabase.");
  }
  return ok;
}

// Data sensor (juga berfungsi sebagai heartbeat).
bool kirimDataKeServer() {
  JsonDocument doc;
  doc["device_code"] = DEVICE_CODE;
  doc["ph"] = roundf(nilaiPH * 100.0) / 100.0;
  doc["temperature"] = roundf(suhuAir * 100.0) / 100.0;
  doc["turbidity"] = roundf(nilaiKekeruhan * 100.0) / 100.0;

  String json;
  serializeJson(doc, json);

  Serial.println();
  Serial.print("Mengirim data: ");
  Serial.println(json);

  String respons;
  int kode = kirimJson("/api/sensors/data", json, respons);

  waktuHeartbeatTerakhir = millis();   // data sudah menandai ESP32 online
  bool ok = (kode == 201);
  catatStatusServer(kode > 0 && kode < 500 && kode != 401 && kode != 403 && kode != 404, kode);

  if (ok) {
    Serial.println("BERHASIL: data tersimpan di server.");
    return true;
  }

  Serial.printf("GAGAL (HTTP %d): %s\n", kode, respons.c_str());
  if (kode == 400) Serial.println("  -> Format/nilai data sensor tidak valid.");
  if (kode == 401) Serial.println("  -> API Key / device_code salah.");
  if (kode == 403) Serial.println("  -> Perangkat dinonaktifkan.");
  if (kode == 404) Serial.println("  -> Perangkat belum terdaftar di tabel devices.");
  if (kode == 429) Serial.println("  -> Terlalu sering kirim; perbesar interval.");
  return false;
}

// ==========================================
// 14. INDIKATOR BUZZER DAN LED
// ==========================================
void perbaruiIndikator() {
  if (!adaMasalah) {
    digitalWrite(PIN_BUZZER, LOW);
    digitalWrite(PIN_LED, LOW);
    statusIndikator = false;
    return;
  }

  unsigned long sekarang = millis();

  if (sekarang - waktuKedipTerakhir >= INTERVAL_KEDIP_MS) {
    waktuKedipTerakhir = sekarang;
    statusIndikator = !statusIndikator;
    digitalWrite(PIN_BUZZER, statusIndikator ? HIGH : LOW);
    digitalWrite(PIN_LED, statusIndikator ? HIGH : LOW);
  }
}

// ==========================================
// 15. SIKLUS PEMBACAAN + PENGIRIMAN
// ==========================================
void siklusData() {
  bacaSemuaSensor();
  evaluasiKualitas();
  tampilkanKeTerminal();

  waktuDataTerakhir = millis();

  bool semuaSensorOk = phTerdeteksi && kekeruhanTerdeteksi && suhuTerdeteksi;

  if (semuaSensorOk) {
    kirimDataKeServer();
  } else {
    // Data palsu tidak dikirim, tetapi website tetap tahu ESP32 hidup + sensor mana yang gangguan.
    Serial.println("Data tidak dikirim (ada sensor bermasalah) - mengirim heartbeat + info gangguan.");
    kirimHeartbeat();
  }
}

// ==========================================
// 16. SETUP
// ==========================================
void setup() {
  Serial.begin(115200);
  delay(1000);

  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_LED, LOW);

  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);

  sensorSuhu.begin();

  Serial.println();
  Serial.println("==============================================");
  Serial.println(" SISTEM MONITORING KUALITAS AIR BERBASIS IoT");
  Serial.println("==============================================");

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(false);
  mulaiWiFi();

  Serial.print("Menghubungkan WiFi");
  unsigned long mulai = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - mulai < WIFI_AWAL_TIMEOUT_MS) {
    delay(300);
    Serial.print(".");
  }
  Serial.println();
  jagaWiFi();   // mencetak IP bila sudah terhubung

  // Langsung beri tahu server: ESP32 sudah NYALA (website -> ONLINE)
  if (WiFi.status() == WL_CONNECTED) {
    bacaSemuaSensor();
    kirimHeartbeat();
  }

  siklusData();   // pembacaan pertama langsung dikirim
}

// ==========================================
// 17. LOOP UTAMA
// ==========================================
void loop() {
  jagaWiFi();

  unsigned long sekarang = millis();

  if (sekarang - waktuDataTerakhir >= INTERVAL_DATA_MS) {
    siklusData();
  } else if (sekarang - waktuHeartbeatTerakhir >= INTERVAL_HEARTBEAT_MS) {
    kirimHeartbeat();
  }

  perbaruiIndikator();
}
