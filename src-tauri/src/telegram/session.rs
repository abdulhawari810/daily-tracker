//! Penyimpanan sesi Telegram berbasis file JSON.
//!
//! Tidak memakai sqlite-storage bawaan grammers (libsql) agar build Android
//! tetap ringan. Isi file ini sangat sensitif (authorization key), jadi
//! diperlakukan seperti password: hanya disimpan di folder data aplikasi.

use std::{
    collections::HashMap,
    path::PathBuf,
    sync::Mutex,
};

use grammers_client::session::{
    BoxFuture, Session, SessionData,
    types::{ChannelState, DcOption, PeerId, PeerInfo, UpdateState, UpdatesState},
};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
struct StoredSession {
    home_dc: i32,
    dc_options: HashMap<i32, DcOption>,
    updates_state: UpdatesState,
}

impl Default for StoredSession {
    fn default() -> Self {
        let base = SessionData::default();
        Self {
            home_dc: base.home_dc,
            dc_options: base.dc_options,
            updates_state: base.updates_state,
        }
    }
}

pub struct FileSession {
    path: PathBuf,
    data: Mutex<StoredSession>,
}

impl FileSession {
    pub fn open(path: PathBuf) -> Self {
        let data = std::fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();

        Self {
            path,
            data: Mutex::new(data),
        }
    }

    fn lock(&self) -> Result<std::sync::MutexGuard<'_, StoredSession>, std::io::Error> {
        self.data
            .lock()
            .map_err(|_| std::io::Error::other("telegram session lock poisoned"))
    }

    /// Tulis ke file sementara lalu rename agar tidak korup saat proses mati di tengah jalan.
    fn persist(&self, data: &StoredSession) {
        let Ok(json) = serde_json::to_vec_pretty(data) else {
            return;
        };
        if let Some(parent) = self.path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let tmp = self.path.with_extension("json.tmp");
        if std::fs::write(&tmp, json).is_ok() {
            let _ = std::fs::rename(&tmp, &self.path);
        }
    }
}

impl Session for FileSession {
    type Error = std::io::Error;

    fn home_dc_id(&self) -> Result<i32, Self::Error> {
        Ok(self.lock()?.home_dc)
    }

    fn set_home_dc_id(&self, dc_id: i32) -> BoxFuture<'_, Result<(), Self::Error>> {
        Box::pin(async move {
            let mut data = self.lock()?;
            data.home_dc = dc_id;
            self.persist(&data);
            Ok(())
        })
    }

    fn dc_option(&self, dc_id: i32) -> Result<Option<DcOption>, Self::Error> {
        Ok(self.lock()?.dc_options.get(&dc_id).cloned())
    }

    fn set_dc_option(&self, dc_option: &DcOption) -> BoxFuture<'_, Result<(), Self::Error>> {
        let dc_option = dc_option.clone();
        Box::pin(async move {
            let mut data = self.lock()?;
            data.dc_options.insert(dc_option.id, dc_option);
            self.persist(&data);
            Ok(())
        })
    }

    fn peer(&self, _peer: PeerId) -> BoxFuture<'_, Result<Option<PeerInfo>, Self::Error>> {
        // Cache peer tidak dipersist: bisa di-resolve ulang dari server kapan saja.
        Box::pin(async move { Ok(None) })
    }

    fn cache_peer(&self, _peer: PeerInfo) -> BoxFuture<'_, Result<(), Self::Error>> {
        Box::pin(async move { Ok(()) })
    }

    fn updates_state(&self) -> BoxFuture<'_, Result<UpdatesState, Self::Error>> {
        Box::pin(async move { Ok(self.lock()?.updates_state.clone()) })
    }

    fn set_update_state(&self, update: UpdateState) -> BoxFuture<'_, Result<(), Self::Error>> {
        Box::pin(async move {
            let mut data = self.lock()?;
            match update {
                UpdateState::All(updates_state) => data.updates_state = updates_state,
                UpdateState::Primary { pts, date, seq } => {
                    data.updates_state.pts = pts;
                    data.updates_state.date = date;
                    data.updates_state.seq = seq;
                }
                UpdateState::Secondary { qts } => data.updates_state.qts = qts,
                UpdateState::Channel { id, pts } => {
                    data.updates_state.channels.retain(|c| c.id != id);
                    data.updates_state.channels.push(ChannelState { id, pts });
                }
            }
            self.persist(&data);
            Ok(())
        })
    }
}
