import DOM from "./dom.js";
import {
  loadData,
  saveData,
  clearAllData,
  getCurrentProject,
  getProjects,
} from "./state.js";
import { renderAllContent, setupBulkAddModal, setupImageModal } from "./ui.js";
import { showConfirmModal, showMessage, safeOn } from "./utils.js";
import { setupEditor } from "./image-editor.js";
import { handleFileSelect } from "./file-handler.js";
import { addProject, addTestCase, updateProjectDesignDocUrl } from "./actions.js";
import { zipAndDownloadAllImages } from "./zip-export.js";

function normalizeDesignDocUrl(value) {
  const trimmed = (value || "").trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function saveCurrentDesignDocUrl() {
  const project = getCurrentProject();
  if (!project || !DOM.designDocUrlInput) return;

  const rawValue = DOM.designDocUrlInput.value.trim();
  if (!rawValue) {
    updateProjectDesignDocUrl("");
    showMessage("設計書URLをクリアしました。");
    return;
  }

  const normalizedUrl = normalizeDesignDocUrl(rawValue);
  try {
    new URL(normalizedUrl);
  } catch {
    showMessage("有効なURLを入力してください。", true);
    DOM.designDocUrlInput.focus();
    return;
  }

  updateProjectDesignDocUrl(normalizedUrl);
  showMessage("設計書URLを保存しました。");
}

async function init() {
  await loadData();

  if (getProjects().length === 0) {
    addProject("新規プロジェクト");
  }

  renderAllContent();
  setupBulkAddModal();
  setupEditor();
  setupImageModal();

  safeOn(DOM.globalPasteArea, "click", () => {
    DOM.globalFileInput.click();
  });

  safeOn(DOM.globalFileInput, "change", async (event) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      await handleFileSelect(files, null);
      event.target.value = "";
    }
  });

  document.addEventListener("paste", async (event) => {
    const items = event.clipboardData?.items;
    if (!items) return;

    for (let index = 0; index < items.length; index += 1) {
      if (items[index].type.includes("image")) {
        const blob = items[index].getAsFile();
        if (blob) {
          await handleFileSelect([blob], null);
        }
      }
    }
  });

  safeOn(DOM.sidebarToggleBtn, "click", () => {
    DOM.sidebar.classList.toggle("open");
  });

  safeOn(DOM.addProjectButton, "click", () => {
    const name = prompt("新しいプロジェクト名を入力してください:");
    if (name) {
      addProject(name.trim());
    }
  });

  safeOn(DOM.addTestCaseButton, "click", () => {
    const project = getCurrentProject();
    if (!project) {
      showMessage("プロジェクトを選択してください。", true);
      return;
    }
    DOM.bulkAddTestCaseModal.style.display = "flex";
  });

  safeOn(DOM.addTestCaseButtonGlobal, "click", () => {
    const project = getCurrentProject();
    if (!project) {
      showMessage("プロジェクトを選択してください。", true);
      return;
    }

    const name = prompt("新しいテストケース名を入力してください:");
    if (name) {
      addTestCase(name.trim());
    }
  });

  safeOn(DOM.saveDataButton, "click", () => {
    saveData();
    showMessage("データを保存しました。");
  });

  safeOn(DOM.bulkDownloadImagesBtn, "click", async () => {
    const project = getCurrentProject();
    if (!project) {
      showMessage("プロジェクトを選択してください。", true);
      return;
    }

    DOM.loadingOverlay.style.display = "flex";
    try {
      await zipAndDownloadAllImages();
    } catch (error) {
      console.error("ZIP export error:", error);
      showMessage("ZIPファイルの生成に失敗しました。", true);
    } finally {
      DOM.loadingOverlay.style.display = "none";
    }
  });

  safeOn(DOM.clearCacheButton, "click", () => {
    showConfirmModal(
      "本当にキャッシュをクリアしますか？<br>全てのデータが削除されます。",
      async () => {
        await clearAllData();
        location.reload();
      }
    );
  });

  safeOn(DOM.saveDesignDocUrlButton, "click", saveCurrentDesignDocUrl);
  safeOn(DOM.designDocUrlInput, "keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveCurrentDesignDocUrl();
    }
  });
  safeOn(DOM.designDocUrlInput, "blur", () => {
    const currentProject = getCurrentProject();
    if (!currentProject) return;

    const nextValue = DOM.designDocUrlInput.value.trim();
    const currentValue = currentProject.designDocUrl || "";
    if (nextValue === currentValue) return;
    saveCurrentDesignDocUrl();
  });

  safeOn(DOM.openDesignDocLink, "click", (event) => {
    if (
      DOM.openDesignDocLink.getAttribute("aria-disabled") === "true" ||
      DOM.openDesignDocLink.classList.contains("disabled")
    ) {
      event.preventDefault();
    }
  });
}

document.addEventListener("DOMContentLoaded", init);
