class SheetMusicEditor {
  constructor() {
    this.selectedRange = null;
    this.fields = {
      title: document.getElementById("title"),
      clef: document.getElementById("clef"),
      key: document.getElementById("key"),
      meter: document.getElementById("meter"),
      unit: document.getElementById("unit"),
      tempo: document.getElementById("tempo"),
      notes: document.getElementById("notes")
    };

    this.noteBar = document.getElementById("note-editor-bar");
    this.noteLabel = document.getElementById("selected-note-label");
    this.files = new FileManager(this);

    this.bindEvents();
    this.initTheme();
    this.files.loadFromBrowser();
    this.render();
    this.render();
  }

  initTheme() {
    const savedTheme = localStorage.getItem("sheet_music_theme") || "light";
    this.applyTheme(savedTheme);

    document.getElementById("btn-theme").addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const next = current === "dark" ? "light" : "dark";
      this.applyTheme(next);
      localStorage.setItem("sheet_music_theme", next);
    });
  }

  applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("btn-theme");
    if (btn) {
      btn.textContent = theme === "dark" ? "☀️ Light Mode" : "🌙 Dark Mode";
    }
  }

  bindEvents() {
    // Auto-render on input changes
    ["clef", "key", "meter", "unit", "tempo", "title"].forEach((id) => {
      this.fields[id].addEventListener("change", () => this.render());
    });
    this.fields.notes.addEventListener("input", () => this.render());

    // Main action buttons
    document.getElementById("btn-render").addEventListener("click", () => this.render());
    document.getElementById("btn-play").addEventListener("click", () => this.playAudio());
    document.getElementById("btn-save").addEventListener("click", () => this.files.saveToBrowser());

    // File menu dropdown
    document.getElementById("file-menu").addEventListener("change", (e) => {
      const action = e.target.value;
      e.target.value = "";
      if (action === "download-json") this.files.downloadJson();
      if (action === "upload-json") this.files.triggerUpload();
      if (action === "export-pdf") this.files.exportPdf();
    });

    // Quick-insert toolbar buttons
    document.querySelectorAll("[data-insert]").forEach((btn) => {
      btn.addEventListener("click", () => this.insertText(btn.dataset.insert));
    });

    // Selected-note modification buttons
    document.querySelectorAll("[data-note-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = JSON.parse(btn.dataset.noteAction);
        this.modifySelectedNote(action);
      });
    });

    document.getElementById("btn-delete-note").addEventListener("click", () => this.deleteSelectedNote());
    document.getElementById("btn-clear-selection").addEventListener("click", () => this.clearSelection());
  }

  getFormData() {
    return {
      title: this.fields.title.value,
      clef: this.fields.clef.value,
      key: this.fields.key.value,
      meter: this.fields.meter.value,
      unit_length: this.fields.unit.value,
      tempo: this.fields.tempo.value,
      notes: this.fields.notes.value
    };
  }

  loadFormData(data) {
    if (data.title) this.fields.title.value = data.title;
    if (data.clef) this.fields.clef.value = data.clef;
    if (data.key) this.fields.key.value = data.key;
    if (data.meter) this.fields.meter.value = data.meter;
    if (data.unit_length) this.fields.unit.value = data.unit_length;
    if (data.tempo) this.fields.tempo.value = data.tempo;
    if (data.notes) this.fields.notes.value = data.notes;

    this.clearSelection();
    this.render();
  }

  buildHeader() {
    const { title, meter, unit_length, tempo, clef, key } = this.getFormData();
    //const clefConfig = clef === "bass" ? "clef=bass octave=-1" : `clef=${clef}`;
    const clefConfig = `clef=${clef}`;

    return (
      `X: 1\n` +
      `T: ${title}\n` +
      `M: ${meter}\n` +
      `L: ${unit_length}\n` +
      `Q: 1/4=${tempo}\n` +
      `K: ${key} ${clefConfig}\n`
    );
  }

  render() {
    const header = this.buildHeader();
    const notes = this.fields.notes.value;
    const fullAbc = header + notes;

    return ABCJS.renderAbc("score-view", fullAbc, {
      responsive: "resize",
      add_classes: true,
      clickListener: (abcElem) => this.handleNoteClick(abcElem, header.length, notes)
    })[0];
  }

  handleNoteClick(abcElem, headerLength, notes) {
    if (!abcElem || !abcElem.pitches || abcElem.pitches.length === 0) {
      this.clearSelection();
      return;
    }

    const start = abcElem.startChar - headerLength;
    const end = abcElem.endChar - headerLength;

    if (start >= 0 && end <= notes.length) {
      this.selectedRange = { start, end };
      this.noteBar.classList.add("active");
      this.noteLabel.textContent = notes.slice(start, end).trim();
    }
  }

  clearSelection() {
    this.selectedRange = null;
    this.noteBar.classList.remove("active");
  }

  insertText(str) {
    const textarea = this.fields.notes;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    textarea.value = textarea.value.slice(0, start) + str + textarea.value.slice(end);
    textarea.focus();
    textarea.setSelectionRange(start + str.length, start + str.length);
    this.render();
  }

  modifySelectedNote(changes) {
    if (!this.selectedRange) return;

    const textarea = this.fields.notes;
    const notes = textarea.value;
    const { start, end } = this.selectedRange;

    const originalToken = notes.slice(start, end);
    const updatedToken = AbcParser.applyChanges(originalToken, changes);

    textarea.value = notes.slice(0, start) + updatedToken + notes.slice(end);
    this.selectedRange = { start, end: start + updatedToken.length };
    this.noteLabel.textContent = updatedToken.trim();
    this.render();
  }

  deleteSelectedNote() {
    if (!this.selectedRange) return;

    const textarea = this.fields.notes;
    const { start, end } = this.selectedRange;

    textarea.value = textarea.value.slice(0, start) + textarea.value.slice(end);
    this.clearSelection();
    this.render();
  }

  playAudio() {
      if (!ABCJS.synth.supportsAudio()) {
        alert("Audio is not supported by your browser.");
        return;
      }

      const visualObj = this.render();
      const synthControl = new ABCJS.synth.SynthController();

      synthControl.load("#audio-controls", null, {
        displayPlay: true,
        displayProgress: true,
        displayWarp: true // Lets you slow down/speed up playback
      });

      synthControl.setTune(visualObj, true);
    }
}

window.addEventListener("DOMContentLoaded", () => {
  window.sheetEditor = new SheetMusicEditor();
});