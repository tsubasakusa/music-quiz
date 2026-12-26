// 包裝 YouTube IFrame Player。整局共用一個播放器，手機瀏覽器才會沿用第一次點擊取得的播放權限。
let apiReady;

function loadApi() {
  apiReady ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = resolve;
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      apiReady = undefined;
      script.remove();
      reject(new Error('YouTube 播放器載入失敗，請檢查網路或擋廣告外掛'));
    };
    document.head.append(script);
  });
  return apiReady;
}

/** onPlaying(isPlaying)、onError(code) */
export async function createPlayer(elementId, { onPlaying, onError }) {
  await loadApi();
  return new Promise((resolve) => {
    const player = new YT.Player(elementId, {
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () =>
          resolve({
            load: ({ videoId, startSec }) => player.loadVideoById({ videoId, startSeconds: startSec }),
            play: () => player.playVideo(),
            pause: () => player.pauseVideo(),
            stop: () => player.stopVideo(),
          }),
        onStateChange: ({ data }) => {
          if (data === YT.PlayerState.PLAYING) onPlaying(true);
          else if (data !== YT.PlayerState.BUFFERING) onPlaying(false);
        },
        onError: ({ data }) => onError(data),
      },
    });
  });
}
