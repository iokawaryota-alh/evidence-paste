import DOM from "./dom.js";
import {
  getCurrentProject,
  getProjects,
  getEvidenceById,
  loadEvidenceImage,
  loadEvidenceThumbnail,
  getSelectedEvidenceId,
  setSelectedEvidence,
  clearSelectedEvidence,
} from "./state.js";
import {
  switchProject,
  renameProject,
  deleteProject,
  removeTestCase,
  updateEvidenceDate,
  removeEvidence,
  addTestCase,
  updateEvidenceText,
  updateTestCaseName,
  updateTestCaseHidden,
} from "./actions.js";
import { openEditorForEvidence } from "./image-editor.js";
import { showMessage, safeOn, formatDateTimeForInput } from "./utils.js";
import { createInlinePasteArea, addDragDropListeners } from "./file-handler.js";

export function renderAllContent() {
  renderProjectNav();
  renderProjectMeta();
  renderTestCases();
}

export function renderProjectNav() {
  const projects = getProjects();
  const currentProject = getCurrentProject();
  DOM.projectNav.innerHTML = "";

  projects.forEach((project) => {
    const navItem = document.createElement("div");
    navItem.className = `project-nav-item ${
      project.id === currentProject?.id ? "active" : ""
    }`;
    navItem.dataset.projectId = project.id;

    const nameSpan = document.createElement("span");
    nameSpan.className = "project-name";
    nameSpan.textContent = project.name;

    const editBtn = document.createElement("button");
    editBtn.className = "edit-project-icon hover:text-blue-400";
    editBtn.innerHTML =
      '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>';
    editBtn.onclick = (e) => {
      e.stopPropagation();
      renameProject(project.id);
    };

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-project-icon p-1 rounded-full hover:bg-red-700";
    deleteBtn.innerHTML =
      '<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 000-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"></path></svg>';
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      deleteProject(project.id);
    };

    navItem.appendChild(nameSpan);
    navItem.appendChild(editBtn);
    navItem.appendChild(deleteBtn);
    navItem.onclick = () => switchProject(project.id);
    DOM.projectNav.appendChild(navItem);
  });
}

function normalizeDisplayUrl(value) {
  const trimmed = (value || "").trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function renderProjectMeta() {
  const project = getCurrentProject();
  const rawValue = project?.designDocUrl || "";
  const resolvedUrl = normalizeDisplayUrl(rawValue);

  if (DOM.designDocUrlInput) {
    DOM.designDocUrlInput.value = rawValue;
    DOM.designDocUrlInput.disabled = !project;
  }

  if (DOM.saveDesignDocUrlButton) {
    DOM.saveDesignDocUrlButton.disabled = !project;
  }

  if (DOM.openDesignDocLink) {
    const hasUrl = Boolean(project && resolvedUrl);
    DOM.openDesignDocLink.href = hasUrl ? resolvedUrl : "#";
    DOM.openDesignDocLink.classList.toggle("disabled", !hasUrl);
    DOM.openDesignDocLink.setAttribute("aria-disabled", String(!hasUrl));
    DOM.openDesignDocLink.tabIndex = hasUrl ? 0 : -1;
  }
}

export function renderTestCases() {
  DOM.testCaseListContainer.innerHTML = "";
  const project = getCurrentProject();

  if (!project) {
    DOM.testCaseListContainer.innerHTML =
      '<p class="text-center text-gray-500 text-xl mt-12">プロジェクトを選択してください。</p>';
    return;
  }

  project.testCases.forEach((testCase) => {
    const section = document.createElement("div");
    section.id = testCase.id;
    section.className = [
      "test-case-section-container",
      "mb-8",
      "p-4",
      "bg-white",
      "rounded-lg",
      "shadow-md",
      testCase.isHidden ? "test-case-section-container-hidden" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const hiddenChecked = testCase.isHidden ? "checked" : "";
    const hiddenStateText = testCase.isHidden
      ? "一覧では折りたたみ表示 / Export対象外"
      : "通常表示 / Export対象";

    section.innerHTML = `
      <div class="test-case-header no-print-on-pdf">
        <div class="test-case-header-main">
          <input
            id="case-name-${testCase.id}"
            type="text"
            value="${escapeHtmlAttribute(testCase.name)}"
            placeholder="テストケース名"
            class="test-case-name-input text-2xl font-bold p-2 flex-grow bg-transparent"
          />
          <span class="test-case-hidden-badge">${
            testCase.isHidden ? "折りたたみ中" : "表示中"
          }</span>
        </div>
        <div class="test-case-header-actions">
          <label class="test-case-hide-toggle" for="case-hidden-${testCase.id}">
            <input
              id="case-hidden-${testCase.id}"
              type="checkbox"
              class="test-case-hidden-checkbox"
              ${hiddenChecked}
            />
            <span>一覧で隠す / Export対象外</span>
          </label>
          <button data-id="${testCase.id}" class="remove-test-case-btn text-gray-500 hover:text-red-600 transition-colors">
            <svg class="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 000-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"></path>
            </svg>
          </button>
        </div>
      </div>
      <div class="test-case-collapsed-bar no-print-on-pdf">
        <span class="test-case-collapsed-name">${escapeHtml(testCase.name)}</span>
        <span class="test-case-collapsed-state">${hiddenStateText}</span>
      </div>
      <h2 class="test-case-section print-only" style="display:none;">${escapeHtml(
        testCase.name
      )}</h2>
      <div class="test-case-body">
        <div class="inline-paste-area-wrapper"></div>
        <div
          id="evidence-container-${testCase.id}"
          class="evidence-list-for-case space-y-6 min-h-[50px] p-2 border border-dashed border-gray-200 rounded-md bg-gray-50"
        ></div>
      </div>
    `;

    section.querySelector(".inline-paste-area-wrapper").appendChild(
      createInlinePasteArea(testCase.id)
    );

    section.querySelector(".remove-test-case-btn").onclick = (e) => {
      e.stopPropagation();
      removeTestCase(testCase.id);
    };

    const nameInput = section.querySelector(`#case-name-${testCase.id}`);
    const hiddenCheckbox = section.querySelector(`#case-hidden-${testCase.id}`);
    const revertCaseName = () => {
      nameInput.value = testCase.name;
    };

    nameInput.onchange = (e) => {
      if (!updateTestCaseName(testCase.id, e.target.value)) {
        revertCaseName();
      }
    };
    nameInput.onblur = (e) => {
      if (!updateTestCaseName(testCase.id, e.target.value)) {
        revertCaseName();
      }
    };
    hiddenCheckbox.onchange = (e) => {
      updateTestCaseHidden(testCase.id, e.target.checked);
    };

    DOM.testCaseListContainer.appendChild(section);
  });

  renderEvidence();
  addDragDropListeners();
}

export function renderEvidence() {
  document
    .querySelectorAll(".evidence-list-for-case")
    .forEach((container) => (container.innerHTML = ""));

  const project = getCurrentProject();
  if (!project) return;

  project.evidenceList.forEach((evidence) => {
    const evidenceElement = createEvidenceElement(evidence);
    const container = document.getElementById(
      `evidence-container-${evidence.testCaseId}`
    );
    if (container) {
      container.appendChild(evidenceElement);
    }
  });

  setupEvidenceObserver();
  addDragDropListeners();
  reapplySelection();
}

let evidenceObserver = null;

function setupEvidenceObserver() {
  if (evidenceObserver) {
    evidenceObserver.disconnect();
  }

  evidenceObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach(async (entry) => {
        if (!entry.isIntersecting) return;

        const evidenceId = entry.target.dataset.evidenceId;
        const imgElement = entry.target.querySelector(".evidence-preview-img");
        const loadingOverlay = entry.target.querySelector(".loading-overlay");
        if (!evidenceId || !imgElement) return;

        if (imgElement.src && imgElement.src.startsWith("blob:")) return;

        if (loadingOverlay) {
          loadingOverlay.style.display = "flex";
        }

        try {
          const thumbnailUrl = await loadEvidenceThumbnail(evidenceId);
          if (thumbnailUrl) {
            imgElement.src = thumbnailUrl;
          }
        } catch (error) {
          console.error("Failed to load thumbnail", evidenceId, error);
        } finally {
          if (loadingOverlay) {
            loadingOverlay.style.display = "none";
          }
        }
      });
    },
    {
      rootMargin: "1200px",
      threshold: 0.01,
    }
  );

  document.querySelectorAll(".evidence-item-wrapper").forEach((element) => {
    evidenceObserver.observe(element);
  });
}

function createEvidenceElement(evidence) {
  const wrapper = document.createElement("div");
  wrapper.id = evidence.id;
  wrapper.dataset.id = evidence.id;
  wrapper.dataset.evidenceId = evidence.id;
  wrapper.className =
    "evidence-item-wrapper bg-white p-4 rounded-lg shadow-sm border border-gray-200 transition-shadow hover:shadow-md relative";
  wrapper.draggable = true;

  wrapper.innerHTML = `
    <div class="evidence-item-layout">
      <div class="evidence-item-info-container">
        <div class="flex items-center justify-between">
          <input
            type="text"
            placeholder="ファイル名 / コメント"
            data-id="${evidence.id}"
            class="evidence-comment-input text-lg font-semibold w-full p-1 bg-transparent border-b border-gray-200 focus:outline-none focus:border-indigo-500"
          />
          <button data-id="${evidence.id}" class="remove-evidence-btn ml-2 text-gray-400 hover:text-red-600">
            <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 000-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"></path>
            </svg>
          </button>
        </div>
        <div class="mt-2 flex items-center gap-2">
          <label class="text-sm text-gray-600 flex-shrink-0">取得日時</label>
          <input
            type="datetime-local"
            value="${formatDateTimeForInput(evidence.originalDate)}"
            data-id="${evidence.id}"
            class="evidence-date-input text-sm p-1 border border-gray-300 rounded-md"
          />
        </div>
        <div class="mt-2">
          <label class="text-sm text-gray-600 block mb-1">メモ・補足</label>
          <textarea
            class="evidence-memo w-full text-sm p-2 border border-gray-300 rounded-md"
            rows="2"
            placeholder="補足メモ"
          ></textarea>
        </div>
        <button data-id="${evidence.id}" class="edit-image-btn mt-3 w-full bg-blue-500 hover:bg-blue-600 text-white text-sm font-bold py-1.5 rounded-lg">
          画像を編集
        </button>
      </div>
      <div class="relative">
        <img
          id="evidence-img-${evidence.id}"
          src="${evidence.thumbnailUrl || "./preview-icon.svg"}"
          alt="エビデンス画像"
          data-id="${evidence.id}"
          class="evidence-preview-img evidence-item-image-preview rounded cursor-pointer"
        />
        <div class="loading-overlay absolute inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center rounded" style="display: none;">
          <div class="text-white text-sm text-center">読み込み中...</div>
        </div>
      </div>
    </div>
  `;

  const commentInput = wrapper.querySelector(".evidence-comment-input");
  const memoInput = wrapper.querySelector(".evidence-memo");
  const dateInput = wrapper.querySelector(".evidence-date-input");

  commentInput.value = evidence.comment || "";
  memoInput.value = evidence.memo || "";

  commentInput.onchange = (e) =>
    updateEvidenceText(evidence.id, { comment: e.target.value });
  commentInput.onblur = (e) =>
    updateEvidenceText(evidence.id, { comment: e.target.value });
  memoInput.onchange = (e) =>
    updateEvidenceText(evidence.id, { memo: e.target.value });
  memoInput.onblur = (e) =>
    updateEvidenceText(evidence.id, { memo: e.target.value });
  dateInput.onchange = (e) =>
    updateEvidenceDate(evidence.id, e.target.value, e.target);

  wrapper.querySelector(".remove-evidence-btn").onclick = () =>
    removeEvidence(evidence.id);
  wrapper.querySelector(".evidence-item-image-preview").onclick = () =>
    openImageModal(evidence.id);
  wrapper.querySelector(".edit-image-btn").onclick = () =>
    openEditorForEvidence(evidence.id);

  wrapper.onclick = (e) => {
    if (
      e.target.matches("input, textarea, button, svg, path, a") ||
      e.target.closest("button")
    ) {
      return;
    }
    toggleEvidenceSelection(evidence.id);
  };

  return wrapper;
}

async function openImageModal(evidenceId) {
  const evidence = getEvidenceById(evidenceId);
  if (!evidence) return;

  if (!evidence.dataUrl || !evidence.dataUrl.startsWith("blob:")) {
    DOM.loadingOverlay.style.display = "flex";

    try {
      const urls = await loadEvidenceImage(evidenceId);
      if (!urls) {
        showMessage("画像の読み込みに失敗しました。", true);
        return;
      }
    } catch (error) {
      console.error("Failed to open image modal", error);
      showMessage("画像の読み込みに失敗しました。", true);
      return;
    } finally {
      DOM.loadingOverlay.style.display = "none";
    }
  }

  DOM.imageModalContent.src = evidence.dataUrl;
  DOM.imageModalOverlay.style.display = "flex";
}

function closeImageModal() {
  DOM.imageModalOverlay.style.display = "none";
  DOM.imageModalContent.src = "";
}

export function setupImageModal() {
  safeOn(DOM.imageModalOverlay, "click", (e) => {
    if (e.target === DOM.imageModalOverlay) {
      closeImageModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && DOM.imageModalOverlay.style.display === "flex") {
      closeImageModal();
    }
  });
}

export function closeSidebar() {
  DOM.sidebar.classList.remove("open");
  document.body.classList.remove("sidebar-open");
}

function toggleEvidenceSelection(evidenceId) {
  const current = getSelectedEvidenceId();

  if (current) {
    const previous = document.getElementById(current);
    previous?.classList.remove("selected");
  }

  if (current === evidenceId) {
    clearSelectedEvidence();
    return;
  }

  setSelectedEvidence(evidenceId);
  document.getElementById(evidenceId)?.classList.add("selected");
}

export function reapplySelection() {
  const current = getSelectedEvidenceId();
  if (current) {
    document.getElementById(current)?.classList.add("selected");
  }
}

export function setupBulkAddModal() {
  if (!DOM.bulkAddTestCaseModal) return;

  const hide = () => {
    DOM.bulkAddTestCaseModal.style.display = "none";
  };

  DOM.bulkAddCancelBtn.onclick = hide;
  DOM.bulkAddConfirmBtn.onclick = () => {
    const start = parseInt(DOM.startTestNoInput.value, 10);
    const end = parseInt(DOM.endTestNoInput.value, 10);

    if (isNaN(start) || isNaN(end) || start < 1 || end < start) {
      showMessage("正しい範囲を入力してください。", true);
      return;
    }

    for (let number = start; number <= end; number += 1) {
      addTestCase(`No.${number}`);
    }

    hide();
    showMessage(`テストケース No.${start} から No.${end} を追加しました。`);
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeHtmlAttribute(value) {
  return escapeHtml(value);
}
