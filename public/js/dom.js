export const $ = (id) => document.getElementById(id);

/** 建立元素。文字一律走 textContent，歌單內容不會被當成 HTML。 */
export function el(tag, props = {}, ...children) {
  const { dataset, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  Object.assign(node.dataset, dataset);
  node.append(...children.filter((child) => child != null && child !== false));
  return node;
}

export async function request(path, { method = 'GET', body, headers } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: { ...(body && { 'content-type': 'application/json' }), ...headers },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('連不上伺服器，請檢查網路後再試一次');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error ?? '發生錯誤，請再試一次'), { status: response.status });
  return data;
}
