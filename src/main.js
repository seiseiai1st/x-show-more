/**
 * X「…さらに表示」チェッカー メインスクリプト
 *
 * X（旧Twitter）のタイムラインにおける「さらに表示」の
 * 表示位置をシミュレーションするロジックを提供する。
 */
import './style.css';

// ========================================
// 定数定義
// ========================================

/** Xの文字数カウント上限（全角140文字 = 280ポイント） */
const MAX_WEIGHTED_LENGTH = 280;

/** ローカルストレージのキー */
const STORAGE_KEY = 'x-show-more-text';

/** トースト表示時間（ミリ秒） */
const TOAST_DURATION = 2000;

// ========================================
// DOM要素の取得
// ========================================
const textarea = document.getElementById('postText');
const charCount = document.getElementById('charCount');
const mobileContent = document.getElementById('mobileContent');
const pcContent = document.getElementById('pcContent');
const postToXBtn = document.getElementById('postToX');
const clearBtn = document.getElementById('clearBtn');
const saveBtn = document.getElementById('saveBtn');
const copyBtn = document.getElementById('copyBtn');
const toast = document.getElementById('toast');

// ========================================
// 文字数カウントロジック
// ========================================

/**
 * 文字の重みを計算する（Xのカウント方式）
 * 全角文字 = 2、半角文字 = 1
 *
 * @param {string} char - 計算対象の文字
 * @returns {number} 文字の重み（1 or 2）
 */
function getCharWeight(char) {
  const code = char.codePointAt(0);

  // 基本ラテン文字、ラテン拡張A/B（半角扱い）
  if (code <= 0x024F) return 1;
  // ラテン拡張追加
  if (code >= 0x1E00 && code <= 0x1EFF) return 1;
  // 一般句読点の一部
  if (code >= 0x2000 && code <= 0x200D) return 1;
  // その他半角記号
  if (code >= 0x2010 && code <= 0x2027) return 1;

  // それ以外は全角扱い
  return 2;
}

/**
 * テキストの重み付き文字数を計算する
 *
 * @param {string} text - 計算対象のテキスト
 * @returns {number} 重み付き文字数
 */
function getWeightedLength(text) {
  let weight = 0;
  for (const char of text) {
    weight += getCharWeight(char);
  }
  return weight;
}

// ========================================
// 「さらに表示」判定ロジック
// ========================================

/**
 * テキストの「さらに表示」の折りたたみ位置を計算する
 *
 * Xの仕様:
 * - 最初の約140文字（全角）/280ポイントまで表示
 * - 改行がブロック区切りとして強く認識される
 * - 280ポイントを超えたブロック全体が隠される
 *
 * @param {string} text - 入力テキスト
 * @returns {{ visibleText: string, hiddenText: string, hasFold: boolean }}
 */
function calculateShowMore(text) {
  // テキストが空の場合
  if (!text || text.trim() === '') {
    return { visibleText: '', hiddenText: '', hasFold: false };
  }

  const totalWeight = getWeightedLength(text);

  // 280ポイント以下なら折りたたみなし
  if (totalWeight <= MAX_WEIGHTED_LENGTH) {
    return { visibleText: text, hiddenText: '', hasFold: false };
  }

  // テキストを改行でブロック分割
  const lines = text.split('\n');
  let accumulatedWeight = 0;
  let foldLineIndex = -1;

  for (let i = 0; i < lines.length; i++) {
    const lineWeight = getWeightedLength(lines[i]);
    // 改行自体も1ポイント（半角扱い）
    const newlineWeight = i < lines.length - 1 ? 1 : 0;

    if (accumulatedWeight + lineWeight + newlineWeight > MAX_WEIGHTED_LENGTH) {
      // このブロックで超過 → ここが折りたたみ位置

      // もし最初の行で超過する場合は、文字単位で切る
      if (i === 0) {
        let charIndex = 0;
        let currentWeight = 0;
        const chars = [...lines[0]];

        for (let j = 0; j < chars.length; j++) {
          const w = getCharWeight(chars[j]);
          if (currentWeight + w > MAX_WEIGHTED_LENGTH) {
            charIndex = j;
            break;
          }
          currentWeight += w;
          charIndex = j + 1;
        }

        const visibleText = lines[0].substring(0, charIndex);
        const hiddenText = lines[0].substring(charIndex) +
          (lines.length > 1 ? '\n' + lines.slice(1).join('\n') : '');

        return { visibleText, hiddenText, hasFold: true };
      }

      // 改行があるブロック境界で折りたたむ
      // 超過したブロックの直前まで表示
      foldLineIndex = i;
      break;
    }

    accumulatedWeight += lineWeight + newlineWeight;
  }

  if (foldLineIndex === -1) {
    // 改行で分割しても超過しない場合（理論的には到達しない）
    return { visibleText: text, hiddenText: '', hasFold: false };
  }

  const visibleText = lines.slice(0, foldLineIndex).join('\n');
  const hiddenText = lines.slice(foldLineIndex).join('\n');

  return { visibleText, hiddenText, hasFold: true };
}

// ========================================
// プレビュー表示
// ========================================

/**
 * HTMLエスケープ処理
 *
 * @param {string} text - エスケープ対象のテキスト
 * @returns {string} エスケープ済みテキスト
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * プレビューを更新する
 * スマホとPCの両方のプレビューカードを更新する
 *
 * @param {string} text - 入力テキスト
 */
function updatePreview(text) {
  const result = calculateShowMore(text);

  // 文字数カウンター更新
  const weightedLen = getWeightedLength(text);
  charCount.textContent = weightedLen;

  // カウンターの色を変更
  if (weightedLen > 25000 * 2) {
    charCount.style.color = 'var(--accent-red)';
  } else if (weightedLen > MAX_WEIGHTED_LENGTH) {
    charCount.style.color = 'var(--accent-blue)';
  } else {
    charCount.style.color = '';
  }

  // 両プレビューに適用
  [mobileContent, pcContent].forEach((container) => {
    container.classList.remove('expanded');

    if (!text || text.trim() === '') {
      container.innerHTML =
        '<span class="no-fold">テキストを入力するとプレビューが表示されます</span>';
      return;
    }

    if (!result.hasFold) {
      // 折りたたみなし → 全文表示
      container.innerHTML = `<span class="visible-text">${escapeHtml(
        result.visibleText
      )}</span>`;
      return;
    }

    // 折りたたみあり
    container.innerHTML = `<span class="visible-text">${escapeHtml(
      result.visibleText
    )}</span><span class="hidden-text">${escapeHtml(
      result.hiddenText
    )}</span><a class="show-more" href="javascript:void(0)">…さらに表示</a><a class="collapse-link" href="javascript:void(0)">…閉じる</a>`;

    // 「さらに表示」クリックイベント
    const showMoreLink = container.querySelector('.show-more');
    const collapseLink = container.querySelector('.collapse-link');

    showMoreLink.addEventListener('click', (e) => {
      e.preventDefault();
      container.classList.add('expanded');
    });

    collapseLink.addEventListener('click', (e) => {
      e.preventDefault();
      container.classList.remove('expanded');
    });
  });
}

// ========================================
// トースト通知
// ========================================

/** トーストタイマー */
let toastTimer = null;

/**
 * トースト通知を表示する
 *
 * @param {string} message - 表示メッセージ
 * @param {'default' | 'success' | 'error'} type - 通知タイプ
 */
function showToast(message, type = 'default') {
  if (toastTimer) clearTimeout(toastTimer);

  toast.textContent = message;
  toast.className = 'toast';
  if (type !== 'default') toast.classList.add(type);

  // 表示アニメーション（少し遅延させて確実に動かす）
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, TOAST_DURATION);
}

// ========================================
// ボタンアクション
// ========================================

/**
 * Xにポストする（Intent API）
 */
function postToX() {
  const text = textarea.value;
  if (!text.trim()) {
    showToast('テキストを入力してください', 'error');
    return;
  }

  const url = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * テキストをLocalStorageに保存する
 */
function saveText() {
  const text = textarea.value;
  localStorage.setItem(STORAGE_KEY, text);
  showToast('保存しました ✓', 'success');
}

/**
 * テキストをクリップボードにコピーする
 */
async function copyText() {
  const text = textarea.value;
  if (!text.trim()) {
    showToast('テキストを入力してください', 'error');
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    showToast('コピーしました ✓', 'success');
  } catch {
    showToast('コピーに失敗しました', 'error');
  }
}

/**
 * 保存データを削除する（確認付き）
 */
function clearSavedData() {
  if (confirm('ブラウザ保存済みのデータを削除します。\nよろしいですか？')) {
    localStorage.removeItem(STORAGE_KEY);
    textarea.value = '';
    updatePreview('');
    showToast('削除しました', 'success');
  }
}

/**
 * 保存済みテキストを読み込む
 */
function loadSavedText() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    textarea.value = saved;
    updatePreview(saved);
  } else {
    updatePreview('');
  }
}

// ========================================
// イベントリスナー
// ========================================

// テキスト入力時のリアルタイムプレビュー更新
textarea.addEventListener('input', () => {
  updatePreview(textarea.value);
});

// ボタンイベント
postToXBtn.addEventListener('click', postToX);
saveBtn.addEventListener('click', saveText);
copyBtn.addEventListener('click', copyText);
clearBtn.addEventListener('click', clearSavedData);

// ========================================
// 初期化
// ========================================

loadSavedText();
