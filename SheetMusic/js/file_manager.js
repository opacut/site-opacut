class FileManager {
  constructor(editor) {
    this.editor = editor;
    this.storageKey = "sheet_music_saved_score";
    this.fileInput = document.getElementById("import-file");
    this.fileInput.addEventListener("change", (e) => this.uploadJson(e));
  }

  saveToBrowser() {
    const payload = this.editor.getFormData();
    localStorage.setItem(this.storageKey, JSON.stringify(payload));
    alert(`Saved "${payload.title}" to browser storage!`);
  }

  loadFromBrowser() {
    const saved = localStorage.getItem(this.storageKey);
    if (saved) {
      try {
        this.editor.loadFormData(JSON.parse(saved));
      } catch (e) {
        console.warn("Could not restore saved score:", e);
      }
    }
  }

  downloadJson() {
    const payload = this.editor.getFormData();
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = (payload.title || "score").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json";

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  triggerUpload() {
    this.fileInput.click();
  }

  uploadJson(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        this.editor.loadFormData(data);
        alert("Score loaded successfully!");
      } catch (err) {
        alert("Error parsing JSON file: " + err.message);
      } finally {
        event.target.value = "";
      }
    };
    reader.readAsText(file);
  }

  exportPdf() {
    this.editor.clearSelection();

    const header = this.editor.buildHeader();
    const notes = this.editor.fields.notes.value;
    const fullAbc = header + notes;

    // Render wide for print layout
    ABCJS.renderAbc("score-view", fullAbc, {
      responsive: "resize",
      staffwidth: 720,
      scale: 1.15,
      add_classes: true
    });

    const restoreScreenView = () => {
      this.editor.render();
      window.removeEventListener("afterprint", restoreScreenView);
    };

    window.addEventListener("afterprint", restoreScreenView);

    requestAnimationFrame(() => {
      window.print();
    });
  }
}