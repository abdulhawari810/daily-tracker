import notificationSoundUrl from "../../sound/sound_notification.mp3";

let audio = null;

/**
 * Putar sound/sound_notification.mp3 (di-bundle Vite sebagai asset).
 * Aman dipanggil kapan saja: kegagalan autoplay/audio diabaikan.
 */
export function playNotificationSound() {
  try {
    if (typeof Audio === "undefined") return;
    if (!audio) {
      audio = new Audio(notificationSoundUrl);
      audio.preload = "auto";
      audio.volume = 0.8;
    }
    audio.currentTime = 0;
    const played = audio.play();
    if (played && typeof played.catch === "function") {
      played.catch(() => {});
    }
  } catch {
    // Audio tidak tersedia / diblokir: abaikan.
  }
}
