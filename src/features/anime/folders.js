// Struktur folder virtual untuk halaman Anime.
// - Folder tipe media otomatis: "@photo", "@video", "@audio", "@document"
// - Subfolder dari hashtag caption, mis. "#anime/naruto" → anime/naruto

const TAG_PATTERN = /#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gu;

/** Ambil semua hashtag dari caption menjadi array segmen: "#anime/naruto" → ["anime","naruto"] */
export function parseTags(text) {
  if (!text) return [];
  const tags = [];
  for (const match of text.matchAll(TAG_PATTERN)) {
    const segments = match[1]
      .split("/")
      .map((segment) => segment.trim().toLowerCase())
      .filter(Boolean);
    if (segments.length > 0) tags.push(segments);
  }
  return tags;
}

const TYPE_LABELS = {
  "@photo": "Gambar",
  "@video": "Video",
  "@audio": "Audio",
  "@document": "Dokumen",
};

export function folderLabel(segment) {
  if (TYPE_LABELS[segment]) return TYPE_LABELS[segment];
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

function createNode(path) {
  return { path, items: [], children: new Map() };
}

function addToPath(root, path, item) {
  let node = root;
  for (const segment of path) {
    let child = node.children.get(segment);
    if (!child) {
      child = createNode([...node.path, segment]);
      node.children.set(segment, child);
    }
    node = child;
  }
  node.items.push(item);
}

export function buildFolderTree(items) {
  const root = createNode([]);
  for (const item of items) {
    addToPath(root, [`@${item.kind}`], item);
    for (const tag of parseTags(item.caption || "")) {
      addToPath(root, tag, item);
    }
  }
  return root;
}

export function getNode(root, path) {
  let node = root;
  for (const segment of path) {
    node = node?.children.get(segment);
  }
  return node ?? null;
}

export function countItems(node) {
  if (!node) return 0;
  let total = node.items.length;
  for (const child of node.children.values()) {
    total += countItems(child);
  }
  return total;
}

/** Semua item di subtree, tanpa duplikat (satu item bisa berada di beberapa folder tag). */
export function collectItems(node) {
  const byId = new Map();
  const walk = (current) => {
    if (!current) return;
    for (const item of current.items) {
      byId.set(item.messageId, item);
    }
    for (const child of current.children.values()) {
      walk(child);
    }
  };
  walk(node);
  return [...byId.values()];
}
