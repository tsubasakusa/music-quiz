CREATE TABLE songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  -- 其他可接受的答案，用 | 分隔（例：Jay Chou|周董）
  title_aliases TEXT NOT NULL DEFAULT '',
  artist_aliases TEXT NOT NULL DEFAULT '',
  year INTEGER NOT NULL,
  -- 從影片第幾秒開始播（跳過 MV 前面的劇情）
  start_sec INTEGER NOT NULL DEFAULT 0
);

-- 一份歌單就是一個主題挑戰；一首歌可以同時在好幾份歌單裡
CREATE TABLE playlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE playlist_songs (
  playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  PRIMARY KEY (playlist_id, song_id)
);
CREATE INDEX playlist_songs_song ON playlist_songs(song_id);
