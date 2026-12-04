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

    this.currentVisualObj = ABCJS.renderAbc("score-view", fullAbc, {
      responsive: "resize",
      add_classes: true,
      selectionColor: "#ef4444",
      clickListener: (abcElem, tuneNumber, classes, analysis) =>
        this.handleNoteClick(abcElem, header.length, notes, analysis)
    })[0];

    this.highlightSelectedNote();
    return this.currentVisualObj;
  }

  getNoteIndexFromCharRange(start, end) {
    if (!this.currentVisualObj || !this.currentVisualObj.lines) return -1;

    const headerLength = this.buildHeader().length;
    const targetStart = start + headerLength;
    const targetEnd = end + headerLength;
    let index = 0;

    for (const line of this.currentVisualObj.lines) {
      if (!line.staff) continue;
      for (const staff of line.staff) {
        if (!staff.voices) continue;
        for (const voice of staff.voices) {
          for (const elem of voice) {
            const abs = elem.abselem || elem;
            const pitches = (abs && abs.abcelem && abs.abcelem.pitches) || elem.pitches;
            if (!pitches || pitches.length === 0) continue;

            const s = (abs && abs.startChar !== undefined) ? abs.startChar : elem.startChar;
            const e = (abs && abs.endChar !== undefined) ? abs.endChar : elem.endChar;
            if (s === targetStart && e === targetEnd) {
              return index;
            }
            index += 1;
          }
        }
      }
    }

    return -1;
  }

  handleNoteClick(abcElem, headerLength, notes, analysis) {
    if (!abcElem || !abcElem.pitches || abcElem.pitches.length === 0) {
      this.clearSelection();
      return;
    }

    const start = abcElem.startChar - headerLength;
    const end = abcElem.endChar - headerLength;

    if (start >= 0 && end <= notes.length) {
      this.selectedRange = { start, end };
      this.selectedNoteIndex = this.getNoteIndexFromCharRange(start, end);
      this.noteBar.classList.add("active");
      this.noteLabel.textContent = notes.slice(start, end).trim();
      this.highlightSelectedNote();
    }
  }

  applyRedToElement(el) {
    if (!el || !el.classList) return;
    el.classList.add("abcjs-note_selected");
    el.querySelectorAll("path, rect, circle, ellipse, polygon, line").forEach((shape) => {
      shape.style.setProperty("fill", "#ef4444", "important");
      shape.style.setProperty("stroke", "#ef4444", "important");
    });
  }

  colorElementSet(elemset, color) {
    if (!Array.isArray(elemset)) return;
    elemset.forEach((el) => {
      if (!el) return;
      if (color) {
        el.classList.add("note-selected");
        el.style.fill = color;
        el.style.stroke = color;
      } else {
        el.classList.remove("note-selected");
        el.style.removeProperty("fill");
        el.style.removeProperty("stroke");
      }
    });
  }

  clearHighlights() {
    document
      .querySelectorAll("#score-view .abcjs-note_selected, #score-view .note-selected")
      .forEach((el) => {
        el.classList.remove("abcjs-note_selected", "note-selected");
        el.querySelectorAll("path, rect, circle, ellipse, polygon, line").forEach((shape) => {
          shape.style.removeProperty("fill");
          shape.style.removeProperty("stroke");
        });
      });
  }

  highlightSelectedNote() {
    this.clearHighlights();
    if (this.selectedNoteIndex === null || this.selectedNoteIndex < 0) return;

    const noteGroups = Array.from(document.querySelectorAll("#score-view svg .abcjs-note"));
    const targetGroup = noteGroups[this.selectedNoteIndex];
    if (targetGroup) {
      this.applyRedToElement(targetGroup);
    }
  }

  clearSelection() {
    this.selectedRange = null;
    this.selectedNoteIndex = null;
    this.noteBar.classList.remove("active");
    this.clearHighlights();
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