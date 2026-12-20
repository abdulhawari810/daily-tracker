-- Al-Qur'an: teks Arab + terjemahan Indonesia.
-- Diisi dari API sesuai kebutuhan lalu disimpan lokal; tidak dibundle di APK.
CREATE TABLE IF NOT EXISTS quran_surahs (
    number INTEGER PRIMARY KEY NOT NULL,
    name_latin TEXT NOT NULL,
    name_arabic TEXT,
    meaning TEXT,
    revelation TEXT,
    verses INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quran_ayahs (
    surah INTEGER NOT NULL,
    ayah INTEGER NOT NULL,
    text_arabic TEXT NOT NULL,
    translation TEXT NOT NULL,
    PRIMARY KEY (surah, ayah),
    FOREIGN KEY (surah) REFERENCES quran_surahs(number) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_quran_ayahs_surah
    ON quran_ayahs(surah, ayah);
