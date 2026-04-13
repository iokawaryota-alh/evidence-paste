import DOM from "./dom.js";
import {
  getEvidenceById,
  updateEvidenceInState,
  saveData,
  loadEvidenceImage,
  replaceLoadedEvidenceImages,
  replaceLoadedEvidenceThumbnail,
} from "./state.js";
import {
  showMessage,
  showLoading,
  hideLoading,
  stampImageWithTextOffthread,
  formatDateTime,
  safeOn,
  showConfirmModal,
  createThumbnailBlob,
} from "./utils.js";
import { saveImageToIndexedDB, getImageFromIndexedDB } from "./indexeddb.js";

let isDrawing = false;
let startX = 0;
let startY = 0;
let history = [];
let activeTool = "none";
let currentImageEvidenceId = null;

export async function openEditorForEvidence(evidenceId) {
  currentImageEvidenceId = evidenceId;
  const evidence = getEvidenceById(evidenceId);
  if (!evidence) {
    showMessage("エビデンスが見つかりません。", true);
    return;
  }

  if (!evidence.baseDataUrl || !evidence.baseDataUrl.startsWith("blob:")) {
    DOM.loadingOverlay.style.display = "flex";
    try {
      const urls = await loadEvidenceImage(evidenceId);
      if (!urls) {
        showMessage("元画像の読み込みに失敗しました。", true);
        return;
      }
    } catch (error) {
      console.error("Failed to load editor image", error);
      showMessage("元画像の読み込みに失敗しました。", true);
      return;
    } finally {
      DOM.loadingOverlay.style.display = "none";
    }
  }

  const img = new Image();
  img.onload = () => {
    DOM.editorCanvas.width = img.width;
    DOM.editorCanvas.height = img.height;
    DOM.editorCtx.clearRect(0, 0, img.width, img.height);
    DOM.editorCtx.drawImage(img, 0, 0);

    history = [DOM.editorCtx.getImageData(0, 0, img.width, img.height)];
    DOM.editorModalOverlay.style.display = "flex";
  };
  img.onerror = () => {
    showMessage("元画像の読み込みに失敗しました。", true);
  };
  img.src = evidence.baseDataUrl;
}

export function setupEditor() {
  if (!DOM.editorCanvas) return;

  const setActiveToolButton = () => {
    [DOM.drawRectBtn, DOM.drawLineBtn].forEach((btn) =>
      btn.classList.remove("active")
    );

    if (activeTool === "rect") DOM.drawRectBtn.classList.add("active");
    if (activeTool === "line") DOM.drawLineBtn.classList.add("active");
  };

  safeOn(DOM.drawRectBtn, "click", () => {
    activeTool = "rect";
    setActiveToolButton();
  });

  safeOn(DOM.drawLineBtn, "click", () => {
    activeTool = "line";
    setActiveToolButton();
  });

  safeOn(DOM.closeEditBtn, "click", () => {
    showConfirmModal("画像編集を破棄して閉じますか？", () => {
      DOM.editorModalOverlay.style.display = "none";
      currentImageEvidenceId = null;
      history = [];
      activeTool = "none";
      isDrawing = false;

      DOM.editorCtx.clearRect(0, 0, DOM.editorCanvas.width, DOM.editorCanvas.height);
      DOM.editorCanvas.width = 0;
      DOM.editorCanvas.height = 0;

      [DOM.drawRectBtn, DOM.drawLineBtn].forEach((btn) =>
        btn?.classList.remove("active")
      );
    });
  });

  safeOn(DOM.undoBtn, "click", () => {
    if (history.length <= 1) return;
    history.pop();
    DOM.editorCtx.putImageData(history[history.length - 1], 0, 0);
  });

  safeOn(DOM.saveEditBtn, "click", async () => {
    if (!currentImageEvidenceId) return;

    showLoading();
    try {
      const evidence = getEvidenceById(currentImageEvidenceId);
      if (!evidence) throw new Error("対象エビデンスが見つかりません。");

      if (!evidence.isEdited) {
        const originalBlob = await getImageFromIndexedDB(`${currentImageEvidenceId}_base`);
        if (originalBlob) {
          await saveImageToIndexedDB(`${currentImageEvidenceId}_original`, originalBlob);
        }
      }

      const mimeType = evidence.originalMimeType || "image/jpeg";
      const quality = mimeType === "image/jpeg" ? 0.92 : undefined;
      const editedBlob = await new Promise((resolve, reject) => {
        DOM.editorCanvas.toBlob((blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("編集画像の保存に失敗しました。"));
          }
        }, mimeType, quality);
      });

      const stampedResult = await stampImageWithTextOffthread(
        editedBlob,
        formatDateTime(evidence.originalDate),
        mimeType
      );
      const thumbnailBlob = await createThumbnailBlob(stampedResult.blob, {
        maxDimension: 320,
        mimeType: "image/jpeg",
        quality: 0.75,
      });

      await saveImageToIndexedDB(`${currentImageEvidenceId}_base`, editedBlob);
      await saveImageToIndexedDB(`${currentImageEvidenceId}_stamped`, stampedResult.blob);
      await saveImageToIndexedDB(`${currentImageEvidenceId}_thumbnail`, thumbnailBlob);

      const { baseDataUrl, dataUrl } = replaceLoadedEvidenceImages(
        currentImageEvidenceId,
        stampedResult.blob,
        editedBlob
      );
      const thumbnailUrl = replaceLoadedEvidenceThumbnail(
        currentImageEvidenceId,
        thumbnailBlob
      );

      updateEvidenceInState(currentImageEvidenceId, {
        baseDataUrl,
        dataUrl,
        thumbnailUrl,
        isEdited: true,
      });

      const previewImage = document.getElementById(`evidence-img-${evidence.id}`);
      if (previewImage) {
        previewImage.src = thumbnailUrl;
      }

      saveData();
      showMessage("画像編集を保存しました。");
      DOM.editorModalOverlay.style.display = "none";
    } catch (error) {
      console.error("Failed to save edited image", error);
      showMessage(`画像編集の保存に失敗しました: ${error.message}`, true);
    } finally {
      hideLoading();
    }
  });

  const getMousePos = (event) => {
    const rect = DOM.editorCanvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const startDrawing = (event) => {
    if (activeTool === "none") return;

    isDrawing = true;
    const position = getMousePos(event);
    startX = position.x;
    startY = position.y;
    DOM.editorCtx.putImageData(history[history.length - 1], 0, 0);
  };

  const draw = (event) => {
    if (!isDrawing) return;

    DOM.editorCtx.putImageData(history[history.length - 1], 0, 0);
    const position = getMousePos(event);
    DOM.editorCtx.strokeStyle = "red";
    DOM.editorCtx.lineWidth = 3;
    DOM.editorCtx.beginPath();

    if (activeTool === "rect") {
      DOM.editorCtx.strokeRect(startX, startY, position.x - startX, position.y - startY);
    } else if (activeTool === "line") {
      DOM.editorCtx.moveTo(startX, startY);
      DOM.editorCtx.lineTo(position.x, position.y);
      DOM.editorCtx.stroke();
    }
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    isDrawing = false;
    history.push(
      DOM.editorCtx.getImageData(0, 0, DOM.editorCanvas.width, DOM.editorCanvas.height)
    );
  };

  safeOn(DOM.editorCanvas, "mousedown", startDrawing);
  safeOn(DOM.editorCanvas, "mousemove", draw);
  safeOn(DOM.editorCanvas, "mouseup", stopDrawing);
  safeOn(DOM.editorCanvas, "mouseout", stopDrawing);
}
