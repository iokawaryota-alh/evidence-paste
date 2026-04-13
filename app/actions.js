import {
  getCurrentProject,
  getEvidenceById,
  addProjectToState,
  switchCurrentProject,
  deleteProjectFromState,
  addTestCaseToState,
  getNextTestCaseNumber,
  removeTestCaseFromState,
  updateEvidenceInState,
  saveData,
  getProjects,
  addEvidenceWithImage,
  removeEvidenceCompletely,
  replaceLoadedEvidenceImages,
  replaceLoadedEvidenceThumbnail,
} from "./state.js";
import { renderAllContent, closeSidebar } from "./ui.js";
import {
  showMessage,
  formatDateTime,
  stampImageWithTextOffthread,
  dataURLToBlob,
  showConfirmModal,
  parseLocalDateTimeToISO,
  formatDateTimeForInput,
  createThumbnailBlob,
} from "./utils.js";
import { getImageFromIndexedDB, saveImageToIndexedDB } from "./indexeddb.js";

export function addProject(name) {
  const newName = name || `新規プロジェクト ${Date.now()}`;
  const newProjectId = `project-${Date.now()}`;

  addProjectToState({
    id: newProjectId,
    name: newName,
    designDocUrl: "",
    testCases: [],
    evidenceList: [],
  });

  renderAllContent();
  saveData();
  showMessage(`新しいプロジェクト「${newName}」を追加しました。`);
}

export function switchProject(projectId) {
  if (switchCurrentProject(projectId)) {
    renderAllContent();
    saveData();
    showMessage(`プロジェクト「${getCurrentProject()?.name || ""}」に切り替えました。`);
  }

  closeSidebar();
}

export function renameProject(projectId) {
  const project = getProjects().find((item) => item.id === projectId);
  if (!project) return;

  const newName = prompt("新しいプロジェクト名を入力してください:", project.name);
  if (!newName || !newName.trim()) return;

  project.name = newName.trim();
  renderAllContent();
  saveData();
  showMessage(`プロジェクト名を「${project.name}」に変更しました。`);
}

export function updateProjectDesignDocUrl(url) {
  const project = getCurrentProject();
  if (!project) return false;

  project.designDocUrl = url;
  saveData();
  renderAllContent();
  return true;
}

export function deleteProject(projectId) {
  const project = getCurrentProject();
  if (!project || project.id !== projectId) return;

  showConfirmModal(
    `プロジェクト「${project.name}」を削除しますか？<br>配下のテストケースとエビデンスも削除されます。`,
    async () => {
      const evidenceIds = project.evidenceList.map((evidence) => evidence.id);
      for (const evidenceId of evidenceIds) {
        await removeEvidenceCompletely(evidenceId);
      }

      if (deleteProjectFromState(projectId)) {
        if (!getCurrentProject()) {
          addProject("新規プロジェクト");
        } else {
          renderAllContent();
          saveData();
          showMessage(`プロジェクト「${project.name}」を削除しました。`);
        }
      }
    }
  );
}

export function addTestCase(name = "", indexToInsert = -1) {
  const project = getCurrentProject();
  if (!project) {
    showMessage("プロジェクトを選択してください。", true);
    return null;
  }

  const id = `tc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const number = getNextTestCaseNumber(project);
  const testCaseName = name === "" ? `No.${number}` : name;

  if (
    !addTestCaseToState(
      {
        id,
        number,
        name: testCaseName,
        evidenceIds: [],
        timestamp: new Date().toISOString(),
        isHidden: false,
      },
      indexToInsert
    )
  ) {
    return null;
  }

  renderAllContent();
  saveData();
  showMessage(`テストケース「${testCaseName}」を追加しました。`);
  return id;
}

export function updateTestCaseHidden(testCaseId, isHidden) {
  const project = getCurrentProject();
  const testCase = project?.testCases.find((item) => item.id === testCaseId);
  if (!testCase) return false;

  testCase.isHidden = Boolean(isHidden);
  saveData();
  renderAllContent();
  showMessage(
    testCase.isHidden
      ? `テストケース「${testCase.name}」を一覧で折りたたみ、Export対象外にしました。`
      : `テストケース「${testCase.name}」を通常表示へ戻しました。`
  );
  return true;
}

export function removeTestCase(testCaseId) {
  showConfirmModal(
    "このテストケースを削除しますか？<br>関連するエビデンスも削除されます。",
    async () => {
      const project = getCurrentProject();
      const evidenceIds =
        project?.evidenceList
          .filter((evidence) => evidence.testCaseId === testCaseId)
          .map((evidence) => evidence.id) || [];

      for (const evidenceId of evidenceIds) {
        await removeEvidenceCompletely(evidenceId);
      }

      if (removeTestCaseFromState(testCaseId)) {
        renderAllContent();
        saveData();
        showMessage("テストケースを削除しました。");
      }
    }
  );
}

export async function addEvidence(
  imageSource,
  originalFilename = "",
  testCaseId = null,
  comment = "",
  date = null
) {
  const project = getCurrentProject();
  if (!project) return;

  let blob;
  if (typeof imageSource === "string") {
    blob = imageSource.startsWith("data:")
      ? dataURLToBlob(imageSource)
      : await fetch(imageSource).then((response) => response.blob());
  } else if (imageSource instanceof Blob) {
    blob = imageSource;
  } else {
    showMessage("サポートされていない画像形式です。", true);
    return;
  }

  const originalMimeType = blob.type || "image/jpeg";

  let evidenceDate;
  if (date instanceof Date) {
    evidenceDate = date;
  } else if (typeof date === "string") {
    evidenceDate = new Date(date);
    if (isNaN(evidenceDate.getTime())) {
      evidenceDate = new Date();
    }
  } else {
    evidenceDate = new Date();
  }

  const stampText = formatDateTime(evidenceDate);
  const stampedResult = await stampImageWithTextOffthread(
    blob,
    stampText,
    originalMimeType
  );
  const thumbnailBlob = await createThumbnailBlob(stampedResult.blob, {
    maxDimension: 320,
    mimeType: "image/jpeg",
    quality: 0.75,
  });

  await addEvidenceWithImage(
    {
      id: `evidence-${crypto.randomUUID()}`,
      originalFilename: originalFilename || "",
      comment: comment || originalFilename,
      memo: "",
      testCaseId: testCaseId || null,
      originalDate: evidenceDate.toISOString(),
      originalMimeType,
      isEdited: false,
    },
    blob,
    stampedResult.blob,
    thumbnailBlob
  );

  saveData();
  renderAllContent();
  showMessage("新しいエビデンスを追加しました。");
}

export async function removeEvidence(evidenceId) {
  await removeEvidenceCompletely(evidenceId);
  renderAllContent();
}

export async function updateEvidenceDate(evidenceId, newDateString, inputElement) {
  const evidence = getEvidenceById(evidenceId);
  if (!evidence) return;

  const newDateISO = parseLocalDateTimeToISO(newDateString);
  if (!newDateISO) {
    showMessage("正しい日時を入力してください。", true);
    inputElement.value = formatDateTimeForInput(evidence.originalDate);
    return;
  }

  const baseBlob = await getImageFromIndexedDB(`${evidenceId}_base`);
  if (!baseBlob) {
    showMessage("元画像の読み込みに失敗しました。", true);
    inputElement.value = formatDateTimeForInput(evidence.originalDate);
    return;
  }

  const stampedResult = await stampImageWithTextOffthread(
    baseBlob,
    formatDateTime(newDateISO),
    evidence.originalMimeType
  );
  const thumbnailBlob = await createThumbnailBlob(stampedResult.blob, {
    maxDimension: 320,
    mimeType: "image/jpeg",
    quality: 0.75,
  });

  await saveImageToIndexedDB(`${evidenceId}_stamped`, stampedResult.blob);
  await saveImageToIndexedDB(`${evidenceId}_thumbnail`, thumbnailBlob);

  const { dataUrl } = replaceLoadedEvidenceImages(
    evidenceId,
    stampedResult.blob,
    baseBlob
  );
  const thumbnailUrl = replaceLoadedEvidenceThumbnail(evidenceId, thumbnailBlob);

  updateEvidenceInState(evidenceId, {
    originalDate: newDateISO,
    dataUrl,
    thumbnailUrl,
  });

  const previewImage = document.querySelector(`#evidence-img-${evidenceId}`);
  if (previewImage) {
    previewImage.src = thumbnailUrl;
  }

  saveData();
  showMessage("取得日時を更新しました。");
}

export function handleDropOnTestCase(evidenceId, newTestCaseId) {
  const evidence = getEvidenceById(evidenceId);
  if (!evidence || evidence.testCaseId === newTestCaseId) return;

  updateEvidenceInState(evidenceId, { testCaseId: newTestCaseId });
  saveData();
  renderAllContent();
}

export function updateEvidenceText(evidenceId, updates) {
  if (!updateEvidenceInState(evidenceId, updates)) {
    return false;
  }

  saveData();
  return true;
}

export function updateTestCaseName(testCaseId, name) {
  const project = getCurrentProject();
  const testCase = project?.testCases.find((item) => item.id === testCaseId);
  if (!testCase) return false;

  const trimmed = name.trim();
  if (!trimmed) return false;

  testCase.name = trimmed;
  saveData();
  renderAllContent();
  return true;
}
