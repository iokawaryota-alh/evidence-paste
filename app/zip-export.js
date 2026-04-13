import DOM from "./dom.js";
import { getCurrentProject } from "./state.js";
import { showMessage, showLoading, hideLoading } from "./utils.js";
import { getImageFromIndexedDB } from "./indexeddb.js";

async function exportProjectToZip() {
  const currentProject = getCurrentProject();
  if (!currentProject || currentProject.evidenceList.length === 0) {
    showMessage("エクスポートするエビデンスがありません。", true);
    return;
  }

  const disableTimestamp = DOM.disableTimestampToggle?.checked || false;

  showLoading();
  showMessage("ZIP 出力を準備しています...");

  try {
    const zip = new JSZip();
    const beforeFolder = zip.folder("Before");
    const afterFolder = zip.folder("After");
    const exportFolder = zip.folder("Export");

    const groupedByTestCase = currentProject.testCases.reduce((acc, testCase) => {
      acc[testCase.id] = {
        name: testCase.name,
        isHidden: Boolean(testCase.isHidden),
        evidence: [],
      };
      return acc;
    }, {});

    const unclassified = [];

    for (const evidence of currentProject.evidenceList) {
      if (evidence.testCaseId && groupedByTestCase[evidence.testCaseId]) {
        groupedByTestCase[evidence.testCaseId].evidence.push(evidence);
      } else {
        unclassified.push(evidence);
      }
    }

    if (unclassified.length > 0) {
      groupedByTestCase.unclassified = {
        name: "未分類",
        isHidden: false,
        evidence: unclassified,
      };
    }

    const testCaseOrder = [
      ...currentProject.testCases,
      ...(unclassified.length > 0 ? [{ id: "unclassified", name: "未分類", isHidden: false }] : []),
    ];

    for (const testCase of testCaseOrder) {
      const group = groupedByTestCase[testCase.id];
      if (!group || group.evidence.length === 0) continue;

      const folderName = sanitizeFileName(group.name);
      const beforeTestCaseFolder = beforeFolder.folder(folderName);
      const afterTestCaseFolder = afterFolder.folder(folderName);
      const exportTestCaseFolder = group.isHidden
        ? null
        : exportFolder.folder(folderName);

      const sortedEvidence = sortEvidenceForZip(testCase.id, group.evidence);

      for (const [index, evidence] of sortedEvidence.entries()) {
        const baseName = sanitizeFileName(
          evidence.comment || `evidence-${index + 1}`
        );
        const mimeType = evidence.originalMimeType || "image/jpeg";
        const extension = mimeType === "image/png" ? "png" : "jpg";
        const fileName = `${String(index + 1).padStart(3, "0")}_${baseName}.${extension}`;

        const originalBlob = evidence.isEdited
          ? await getImageFromIndexedDB(`${evidence.id}_original`)
          : await getImageFromIndexedDB(`${evidence.id}_base`);

        if (originalBlob) {
          beforeTestCaseFolder.file(fileName, originalBlob, {
            date: new Date(evidence.originalDate),
          });
        }

        if (evidence.isEdited) {
          const afterBlob = disableTimestamp
            ? await getImageFromIndexedDB(`${evidence.id}_base`)
            : await getImageFromIndexedDB(`${evidence.id}_stamped`);

          if (afterBlob) {
            afterTestCaseFolder.file(fileName, afterBlob, {
              date: new Date(evidence.originalDate),
            });
          }
        }

        if (exportTestCaseFolder) {
          const exportBlob = disableTimestamp
            ? await getImageFromIndexedDB(`${evidence.id}_base`)
            : await getImageFromIndexedDB(`${evidence.id}_stamped`);

          if (!exportBlob) {
            console.error(`No export image found for ${evidence.id}`);
            continue;
          }

          exportTestCaseFolder.file(fileName, exportBlob, {
            date: new Date(evidence.originalDate),
          });
        }
      }
    }

    const zipBlob = await zip.generateAsync({
      type: "blob",
      compression: "DEFLATE",
    });

    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const fileName = `${sanitizeFileName(currentProject.name)}_${timestamp}.zip`;

    const link = document.createElement("a");
    link.href = URL.createObjectURL(zipBlob);
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);

    showMessage("ZIP ファイルのエクスポートを開始しました。");
  } catch (error) {
    console.error("ZIP export failed:", error);
    showMessage(`ZIP 出力中にエラーが発生しました: ${error.message}`, true);
  } finally {
    hideLoading();
  }
}

function sortEvidenceForZip(testCaseId, evidenceList) {
  const containerElement = document.getElementById(`evidence-container-${testCaseId}`);
  const sortedEvidence = [...evidenceList];

  if (!containerElement) {
    return sortedEvidence.sort(
      (a, b) => new Date(a.originalDate) - new Date(b.originalDate)
    );
  }

  const domOrder = Array.from(containerElement.children)
    .map((element) => element.dataset.evidenceId)
    .filter(Boolean);

  return sortedEvidence.sort((a, b) => {
    const indexA = domOrder.indexOf(a.id);
    const indexB = domOrder.indexOf(b.id);
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });
}

function sanitizeFileName(name) {
  if (!name) return "untitled";
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 100);
}

export function setupZipExport(button) {
  if (button) {
    button.addEventListener("click", exportProjectToZip);
  }
}

export { exportProjectToZip as zipAndDownloadAllImages };
