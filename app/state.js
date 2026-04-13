import {
  saveImageToIndexedDB,
  getImageFromIndexedDB,
  deleteImageFromIndexedDB,
  clearAllImagesFromIndexedDB,
  getAllImageKeysFromIndexedDB,
  openDatabase,
} from "./indexeddb.js";

const LOCAL_STORAGE_KEY = "webEvidenceToolProjects_v1";

const projects = [];
let currentProjectId = null;

const loadedThumbnailUrls = new Map();
const loadedImageUrls = new Map();
const MAX_LOADED_THUMBNAILS = 200;
const MAX_LOADED_IMAGES = 20;
const thumbnailLoadQueue = [];
const imageLoadQueue = [];
const loadingThumbnails = new Set();
const loadingEvidences = new Set();

let draggedItem = null;
let selectedEvidenceId = null;

export function getProjects() {
  return projects;
}

export function getCurrentProjectId() {
  return currentProjectId;
}

export function getDraggedItem() {
  return draggedItem;
}

export function getSelectedEvidenceId() {
  return selectedEvidenceId;
}

export function setDraggedItem(item) {
  draggedItem = item;
}

export function clearDraggedItem() {
  draggedItem = null;
}

export function setSelectedEvidence(evidenceId) {
  selectedEvidenceId = evidenceId;
}

export function clearSelectedEvidence() {
  selectedEvidenceId = null;
}

export function getCurrentProject() {
  return projects.find((project) => project.id === currentProjectId) || null;
}

export function getEvidenceById(evidenceId) {
  const project = getCurrentProject();
  if (!project) return null;
  return project.evidenceList.find((evidence) => evidence.id === evidenceId) || null;
}

export function getNextTestCaseNumber(project) {
  if (project.testCases.length === 0) return 1;

  const nums = project.testCases
    .map((testCase) => {
      const match = testCase.name.match(/^No\.(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    })
    .filter((num) => num > 0);

  return nums.length > 0 ? Math.max(...nums) + 1 : 1;
}

export function addProjectToState(project) {
  if (!Object.prototype.hasOwnProperty.call(project, "designDocUrl")) {
    project.designDocUrl = "";
  }
  if (Array.isArray(project.testCases)) {
    project.testCases = project.testCases.map((testCase) => ({
      isHidden: false,
      ...testCase,
    }));
  }
  projects.push(project);
  currentProjectId = project.id;
}

export function switchCurrentProject(projectId) {
  if (currentProjectId === projectId) return false;
  currentProjectId = projectId;
  return true;
}

export function deleteProjectFromState(projectId) {
  const index = projects.findIndex((project) => project.id === projectId);
  if (index === -1) return false;

  projects.splice(index, 1);
  if (currentProjectId === projectId) {
    currentProjectId = projects[0]?.id || null;
  }

  return true;
}

export function addTestCaseToState(testCase, indexToInsert = -1) {
  const project = getCurrentProject();
  if (!project) return false;

  if (indexToInsert === -1 || indexToInsert >= project.testCases.length) {
    project.testCases.push(testCase);
  } else {
    project.testCases.splice(indexToInsert, 0, testCase);
  }

  return true;
}

export function removeTestCaseFromState(testCaseId) {
  const project = getCurrentProject();
  if (!project) return false;

  const index = project.testCases.findIndex((testCase) => testCase.id === testCaseId);
  if (index === -1) return false;

  project.testCases.splice(index, 1);
  return true;
}

export function updateEvidenceInState(evidenceId, newProps) {
  const evidence = getEvidenceById(evidenceId);
  if (!evidence) return false;

  Object.assign(evidence, newProps);
  return true;
}

function touchQueue(queue, id) {
  const existingIndex = queue.indexOf(id);
  if (existingIndex !== -1) {
    queue.splice(existingIndex, 1);
  }
  queue.push(id);
}

function unloadEvidenceThumbnail(evidenceId) {
  if (loadingThumbnails.has(evidenceId)) return;

  const thumbnailUrl = loadedThumbnailUrls.get(evidenceId);
  if (!thumbnailUrl) return;

  URL.revokeObjectURL(thumbnailUrl);
  loadedThumbnailUrls.delete(evidenceId);

  const queueIndex = thumbnailLoadQueue.indexOf(evidenceId);
  if (queueIndex !== -1) {
    thumbnailLoadQueue.splice(queueIndex, 1);
  }

  const evidence = getEvidenceById(evidenceId);
  if (evidence) {
    delete evidence.thumbnailUrl;
  }
}

function unloadEvidenceImage(evidenceId) {
  if (loadingEvidences.has(evidenceId)) return;

  const urls = loadedImageUrls.get(evidenceId);
  if (!urls) return;

  URL.revokeObjectURL(urls.dataUrl);
  URL.revokeObjectURL(urls.baseDataUrl);
  loadedImageUrls.delete(evidenceId);

  const queueIndex = imageLoadQueue.indexOf(evidenceId);
  if (queueIndex !== -1) {
    imageLoadQueue.splice(queueIndex, 1);
  }

  const evidence = getEvidenceById(evidenceId);
  if (evidence) {
    delete evidence.dataUrl;
    delete evidence.baseDataUrl;
  }
}

function registerLoadedThumbnail(evidenceId, thumbnailUrl) {
  unloadEvidenceThumbnail(evidenceId);
  loadedThumbnailUrls.set(evidenceId, thumbnailUrl);
  touchQueue(thumbnailLoadQueue, evidenceId);

  if (thumbnailLoadQueue.length > MAX_LOADED_THUMBNAILS) {
    unloadEvidenceThumbnail(thumbnailLoadQueue[0]);
  }
}

function registerLoadedImage(evidenceId, dataUrl, baseDataUrl) {
  unloadEvidenceImage(evidenceId);
  loadedImageUrls.set(evidenceId, { dataUrl, baseDataUrl });
  touchQueue(imageLoadQueue, evidenceId);

  if (imageLoadQueue.length > MAX_LOADED_IMAGES) {
    unloadEvidenceImage(imageLoadQueue[0]);
  }
}

export async function addEvidenceWithImage(
  evidenceData,
  baseBlob,
  stampedBlob,
  thumbnailBlob
) {
  const evidenceId = evidenceData.id;

  await saveImageToIndexedDB(`${evidenceId}_base`, baseBlob);
  await saveImageToIndexedDB(`${evidenceId}_stamped`, stampedBlob);
  await saveImageToIndexedDB(`${evidenceId}_thumbnail`, thumbnailBlob);

  const baseDataUrl = URL.createObjectURL(baseBlob);
  const dataUrl = URL.createObjectURL(stampedBlob);
  const thumbnailUrl = URL.createObjectURL(thumbnailBlob);

  evidenceData.baseDataUrl = baseDataUrl;
  evidenceData.dataUrl = dataUrl;
  evidenceData.thumbnailUrl = thumbnailUrl;

  const project = getCurrentProject();
  if (project) {
    project.evidenceList.push(evidenceData);
  }

  registerLoadedImage(evidenceId, dataUrl, baseDataUrl);
  registerLoadedThumbnail(evidenceId, thumbnailUrl);
  saveData();
}

export async function loadEvidenceThumbnail(evidenceId) {
  if (loadingThumbnails.has(evidenceId)) {
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        if (!loadingThumbnails.has(evidenceId)) {
          clearInterval(checkInterval);
          resolve(loadedThumbnailUrls.get(evidenceId) || null);
        }
      }, 50);
    });
  }

  const existingUrl = loadedThumbnailUrls.get(evidenceId);
  if (existingUrl && existingUrl.startsWith("blob:")) {
    touchQueue(thumbnailLoadQueue, evidenceId);
    return existingUrl;
  }

  loadingThumbnails.add(evidenceId);

  try {
    const thumbnailBlob = await getImageFromIndexedDB(`${evidenceId}_thumbnail`);
    if (!thumbnailBlob) return null;

    const thumbnailUrl = URL.createObjectURL(thumbnailBlob);
    registerLoadedThumbnail(evidenceId, thumbnailUrl);

    const evidence = getEvidenceById(evidenceId);
    if (evidence) {
      evidence.thumbnailUrl = thumbnailUrl;
    }

    return thumbnailUrl;
  } catch (error) {
    console.error(`Failed to load thumbnail: ${evidenceId}`, error);
    return null;
  } finally {
    loadingThumbnails.delete(evidenceId);
  }
}

export async function loadEvidenceImage(evidenceId) {
  if (loadingEvidences.has(evidenceId)) {
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        if (!loadingEvidences.has(evidenceId)) {
          clearInterval(checkInterval);
          resolve(loadedImageUrls.get(evidenceId) || null);
        }
      }, 50);
    });
  }

  const existingUrls = loadedImageUrls.get(evidenceId);
  if (
    existingUrls &&
    existingUrls.dataUrl?.startsWith("blob:") &&
    existingUrls.baseDataUrl?.startsWith("blob:")
  ) {
    touchQueue(imageLoadQueue, evidenceId);
    return existingUrls;
  }

  loadingEvidences.add(evidenceId);

  try {
    const [baseBlob, stampedBlob] = await Promise.all([
      getImageFromIndexedDB(`${evidenceId}_base`),
      getImageFromIndexedDB(`${evidenceId}_stamped`),
    ]);

    if (!baseBlob || !stampedBlob) {
      return null;
    }

    const baseDataUrl = URL.createObjectURL(baseBlob);
    const dataUrl = URL.createObjectURL(stampedBlob);
    registerLoadedImage(evidenceId, dataUrl, baseDataUrl);

    const evidence = getEvidenceById(evidenceId);
    if (evidence) {
      evidence.baseDataUrl = baseDataUrl;
      evidence.dataUrl = dataUrl;
    }

    return { baseDataUrl, dataUrl };
  } catch (error) {
    console.error(`Failed to load evidence image: ${evidenceId}`, error);
    return null;
  } finally {
    loadingEvidences.delete(evidenceId);
  }
}

export function replaceLoadedEvidenceThumbnail(evidenceId, thumbnailBlob) {
  const thumbnailUrl = URL.createObjectURL(thumbnailBlob);
  registerLoadedThumbnail(evidenceId, thumbnailUrl);

  const evidence = getEvidenceById(evidenceId);
  if (evidence) {
    evidence.thumbnailUrl = thumbnailUrl;
  }

  return thumbnailUrl;
}

export function replaceLoadedEvidenceImages(evidenceId, stampedBlob, baseBlob) {
  const dataUrl = URL.createObjectURL(stampedBlob);
  const baseDataUrl = URL.createObjectURL(baseBlob);
  registerLoadedImage(evidenceId, dataUrl, baseDataUrl);

  const evidence = getEvidenceById(evidenceId);
  if (evidence) {
    evidence.dataUrl = dataUrl;
    evidence.baseDataUrl = baseDataUrl;
  }

  return { dataUrl, baseDataUrl };
}

export function saveData() {
  try {
    const data = {
      projects: projects.map((project) => ({
        ...project,
        evidenceList: project.evidenceList.map((evidence) => ({
          id: evidence.id,
          originalFilename: evidence.originalFilename,
          comment: evidence.comment,
          memo: evidence.memo,
          testCaseId: evidence.testCaseId,
          originalDate: evidence.originalDate,
          originalMimeType: evidence.originalMimeType,
          isEdited: evidence.isEdited,
        })),
      })),
      currentProjectId,
    };

    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Failed to save data", error);
  }
}

function getExpectedImageKeysForEvidence(evidence) {
  const keys = [
    `${evidence.id}_base`,
    `${evidence.id}_stamped`,
    `${evidence.id}_thumbnail`,
  ];

  if (evidence.isEdited) {
    keys.push(`${evidence.id}_original`);
  }

  return keys;
}

async function synchronizePersistedData() {
  const actualKeys = new Set(await getAllImageKeysFromIndexedDB());
  const expectedKeys = new Set();
  let didChange = false;

  for (const project of projects) {
    const filteredEvidenceList = [];

    for (const evidence of project.evidenceList || []) {
      const requiredKeys = getExpectedImageKeysForEvidence(evidence);
      const hasAllRequiredKeys = requiredKeys.every((key) => actualKeys.has(key));

      if (!hasAllRequiredKeys) {
        didChange = true;
        continue;
      }

      requiredKeys.forEach((key) => expectedKeys.add(key));
      filteredEvidenceList.push(evidence);
    }

    if (filteredEvidenceList.length !== project.evidenceList.length) {
      project.evidenceList = filteredEvidenceList;
    }
  }

  for (const key of actualKeys) {
    if (!expectedKeys.has(key)) {
      await deleteImageFromIndexedDB(key);
      didChange = true;
    }
  }

  if (didChange) {
    saveData();
  }
}

export async function loadData() {
  try {
    await openDatabase();

    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!stored) return;

    const parsed = JSON.parse(stored);
    projects.length = 0;
    projects.push(
      ...(parsed.projects || []).map((project) => ({
        designDocUrl: "",
        ...project,
        testCases: (project.testCases || []).map((testCase) => ({
          isHidden: false,
          ...testCase,
        })),
      }))
    );
    currentProjectId = parsed.currentProjectId || null;
    await synchronizePersistedData();
  } catch (error) {
    console.error("Failed to load data", error);
  }
}

export async function removeEvidenceCompletely(evidenceId) {
  while (loadingEvidences.has(evidenceId) || loadingThumbnails.has(evidenceId)) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  unloadEvidenceImage(evidenceId);
  unloadEvidenceThumbnail(evidenceId);

  await deleteImageFromIndexedDB(`${evidenceId}_base`);
  await deleteImageFromIndexedDB(`${evidenceId}_stamped`);
  await deleteImageFromIndexedDB(`${evidenceId}_thumbnail`);
  await deleteImageFromIndexedDB(`${evidenceId}_original`);

  const project = getCurrentProject();
  if (project) {
    project.evidenceList = project.evidenceList.filter(
      (evidence) => evidence.id !== evidenceId
    );
  }

  saveData();
}

export async function clearAllData() {
  for (const evidenceId of Array.from(loadedImageUrls.keys())) {
    unloadEvidenceImage(evidenceId);
  }

  for (const evidenceId of Array.from(loadedThumbnailUrls.keys())) {
    unloadEvidenceThumbnail(evidenceId);
  }

  await clearAllImagesFromIndexedDB();
  localStorage.removeItem(LOCAL_STORAGE_KEY);

  projects.length = 0;
  currentProjectId = null;
  thumbnailLoadQueue.length = 0;
  imageLoadQueue.length = 0;
}
