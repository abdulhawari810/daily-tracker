//! Unggah file apa pun ke channel penyimpanan pribadi lewat MTProto.
//!
//! Channel "Gudang Pribadi" dibuat otomatis saat pertama kali dipakai.
//! Modul ini tidak menyentuh Saved Messages.

use std::{
    pin::Pin,
    task::{Context, Poll},
    time::{Duration, Instant},
};

use grammers_client::{
    Client, message::InputMessage, peer::Peer, session::types::PeerRef, tl,
};
use tokio::io::{AsyncRead, ReadBuf};

/// Channel penyimpanan yang dibuat otomatis bila belum ada.
pub const STORAGE_CHANNEL_TITLE: &str = "Gudang Pribadi";
/// Batas upload Telegram untuk akun gratis (2 GB).
pub const MAX_UPLOAD_BYTES: u64 = 2 * 1024 * 1024 * 1024;
/// Jarak minimum antar event progres.
const PROGRESS_INTERVAL: Duration = Duration::from_millis(200);

/// Cari channel "Gudang Pribadi"; buat baru (broadcast channel) bila belum ada.
pub async fn ensure_storage_peer(client: &Client) -> Result<PeerRef, String> {
    if let Some(peer) = find_storage_peer(client).await? {
        return Ok(peer);
    }

    client
        .invoke(&tl::functions::channels::CreateChannel {
            broadcast: true,
            megagroup: false,
            for_import: false,
            forum: false,
            title: STORAGE_CHANNEL_TITLE.to_string(),
            about: "Penyimpanan file pribadi Daily Tracker".to_string(),
            geo_point: None,
            address: None,
            ttl_period: None,
        })
        .await
        .map_err(|e| format!("Gagal membuat channel {STORAGE_CHANNEL_TITLE}: {e}"))?;

    find_storage_peer(client)
        .await?
        .ok_or_else(|| format!("Channel {STORAGE_CHANNEL_TITLE} tidak ditemukan setelah dibuat."))
}

async fn find_storage_peer(client: &Client) -> Result<Option<PeerRef>, String> {
    let mut dialogs = client.iter_dialogs();
    while let Some(dialog) = dialogs.next().await.map_err(|e| e.to_string())? {
        if let Peer::Channel(channel) = dialog.peer()
            && channel
                .title()
                .trim()
                .eq_ignore_ascii_case(STORAGE_CHANNEL_TITLE)
        {
            return Ok(Some(dialog.peer_ref()));
        }
    }
    Ok(None)
}

/// Upload isi `reader` (ukuran `size` byte) lalu kirim sebagai dokumen ke `peer`.
///
/// `on_progress(uploaded, total)` dipanggil berkala selama upload.
/// Mengembalikan message id pesan yang tersimpan di Telegram.
pub async fn upload_reader<R>(
    client: &Client,
    peer: PeerRef,
    name: &str,
    size: u64,
    reader: &mut R,
    on_progress: &mut (dyn FnMut(u64, u64) + Send),
) -> Result<i32, String>
where
    R: AsyncRead + Unpin,
{
    if size == 0 {
        return Err("File kosong.".to_string());
    }
    if size > MAX_UPLOAD_BYTES {
        return Err("Ukuran file melebihi batas 2 GB.".to_string());
    }
    let stream_size = usize::try_from(size)
        .map_err(|_| "Ukuran file tidak didukung perangkat ini.".to_string())?;
    let name = if name.trim().is_empty() {
        "file".to_string()
    } else {
        name.to_string()
    };

    let mut progress = ProgressReader {
        inner: reader,
        uploaded: 0,
        total: size,
        last_emit: Instant::now(),
        on_progress,
    };

    let uploaded = client
        .upload_stream(&mut progress, stream_size, name)
        .await
        .map_err(|e| format!("Upload gagal: {e}"))?;
    (progress.on_progress)(size, size);

    let message = client
        .send_message(peer, InputMessage::new().document(uploaded))
        .await
        .map_err(|e| format!("Gagal menyimpan file ke Telegram: {e}"))?;

    Ok(message.id())
}

/// Pembungkus AsyncRead yang melaporkan berapa byte sudah dibaca grammers.
struct ProgressReader<'a, R> {
    inner: &'a mut R,
    uploaded: u64,
    total: u64,
    last_emit: Instant,
    on_progress: &'a mut (dyn FnMut(u64, u64) + Send),
}

impl<R: AsyncRead + Unpin> AsyncRead for ProgressReader<'_, R> {
    fn poll_read(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
        let filled_before = buf.filled().len();
        let this = self.get_mut();
        let result = Pin::new(&mut *this.inner).poll_read(cx, buf);

        if let Poll::Ready(Ok(())) = &result {
            let read = (buf.filled().len() - filled_before) as u64;
            if read > 0 {
                this.uploaded += read;
                let now = Instant::now();
                if now.duration_since(this.last_emit) >= PROGRESS_INTERVAL
                    || this.uploaded >= this.total
                {
                    this.last_emit = now;
                    (this.on_progress)(this.uploaded, this.total);
                }
            }
        }

        result
    }
}
