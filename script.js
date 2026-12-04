"use strict";

const ANIMALS = ["Cow", "Cat", "Dog", "Rabbit", "Elephant"];
const POSITIONS = ["Top left", "Top right", "Bottom left", "Bottom right"];
const ROUND_SECONDS = 180;
const POINTS_PER_PIECE = 10;
const CELEBRATION_MS = 1500;
const DEFAULT_TIP = "Look for matching colors and shapes.";
const SELECTION_TIP = "Now choose the matching space.";

const game = document.getElementById("game");
const puzzleGrid = document.getElementById("puzzle-grid");
const pieceTray = document.getElementById("piece-tray");
const animalName = document.getElementById("animal-name");
const timer = document.getElementById("timer");
const timeCard = document.getElementById("time-card");
const scoreDisplay = document.getElementById("score");
const completedDisplay = document.getElementById("completed");
const pieceCount = document.getElementById("piece-count");
const progressDots = document.querySelectorAll("#progress-dots span");
const tip = document.getElementById("tip");
const tipIcon = document.getElementById("tip-icon");
const feedback = document.getElementById("feedback");
const celebration = document.getElementById("celebration");
const helpButton = document.getElementById("help-button");
const helpDialog = document.getElementById("help-dialog");
const resultDialog = document.getElementById("result-dialog");
const resultTitle = document.getElementById("result-title");
const resultMessage = document.getElementById("result-message");
const finalScore = document.getElementById("final-score");
const finalCompleted = document.getElementById("final-completed");
const playAgain = document.getElementById("play-again");

let puzzleOrder = [];
let slots = [];
let pieces = [];
let currentAnimal;
let selectedPiece = null;
let filledCount = 0;
let completedPuzzles = 0;
let score = 0;
let phase = "playing";
let deadline = null;
let clockId = null;
let nextPuzzleId = null;
let drag = null;
let handledDragPiece = null;

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function showTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, "0");
  const display = minutes + ":" + remainder;
  if (timer.textContent !== display) {
    timer.textContent = display;
  }
  timeCard.classList.toggle("is-low", seconds <= 15);
}

function startClock() {
  if (deadline === null) {
    deadline = Date.now() + ROUND_SECONDS * 1000;
    clockId = window.setInterval(updateClock, 100);
  }
}

function updateClock() {
  if (deadline === null) {
    return;
  }
  const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  showTime(remaining);
  if (remaining === 0) {
    finishGame(false);
  }
}

function stopClock() {
  window.clearInterval(clockId);
  clockId = null;
  deadline = null;
}

function canPlay() {
  if (phase !== "playing") {
    return false;
  }
  if (deadline !== null && Date.now() >= deadline) {
    updateClock();
    return false;
  }
  return true;
}

function showFeedback(message = DEFAULT_TIP, success = false) {
  feedback.textContent = message;
  tip.classList.toggle("is-success", success);
  tipIcon.setAttribute("href", success ? "#icon-check" : "#icon-bulb");
}

function showPieceProgress() {
  pieceCount.textContent = filledCount + " of " + POSITIONS.length + " pieces placed";
  progressDots.forEach((dot, index) => {
    dot.classList.toggle("is-filled", index < filledCount);
  });
}

function addArtwork(element, index) {
  element.style.setProperty("--tile-x", index % 2 === 0 ? "0%" : "100%");
  element.style.setProperty("--tile-y", index < 2 ? "0%" : "100%");
  const art = document.createElement("span");
  art.className = "piece-art";
  art.setAttribute("aria-hidden", "true");
  element.append(art);
}

function makeSlot(position, index) {
  const slot = document.createElement("button");
  slot.type = "button";
  slot.className = "puzzle-slot";
  slot.dataset.slot = index;
  slot.setAttribute("aria-label", position + " space");
  addArtwork(slot, index);

  const plus = document.createElement("span");
  plus.className = "slot-plus";
  plus.setAttribute("aria-hidden", "true");
  slot.append(plus);
  return slot;
}

function makeTraySpace(index, trayIndex) {
  const space = document.createElement("div");
  space.className = "tray-space";

  const piece = document.createElement("button");
  piece.type = "button";
  piece.className = "piece";
  piece.dataset.piece = index;
  piece.setAttribute("aria-label", "Puzzle piece " + (trayIndex + 1));
  piece.setAttribute("aria-pressed", "false");
  addArtwork(piece, index);
  pieces[index] = piece;
  space.append(piece);
  return space;
}

function showPuzzle(focusPiece = false) {
  phase = "playing";
  currentAnimal = puzzleOrder[completedPuzzles];
  filledCount = 0;
  selectedPiece = null;
  handledDragPiece = null;
  pieces = [];

  animalName.textContent = currentAnimal;
  puzzleGrid.setAttribute("aria-label", currentAnimal + " puzzle spaces");
  game.style.setProperty("--puzzle-image", 'url("animals/' + currentAnimal.toLowerCase() + '.svg")');
  puzzleGrid.classList.remove("is-complete", "has-selection");
  celebration.hidden = true;
  showPieceProgress();
  showFeedback();

  slots = POSITIONS.map(makeSlot);
  puzzleGrid.replaceChildren(...slots);
  const pieceOrder = shuffle(POSITIONS.map((_, index) => index));
  pieceTray.replaceChildren(...pieceOrder.map(makeTraySpace));

  if (focusPiece && !helpDialog.open) {
    pieceTray.querySelector(".piece").focus();
  }
}

function setSelection(index) {
  selectedPiece = index;
  pieces.forEach((piece, pieceIndex) => {
    piece.setAttribute("aria-pressed", String(pieceIndex === index));
  });
  puzzleGrid.classList.toggle("has-selection", index !== null);
}

function completePuzzle(fromKeyboard) {
  phase = "celebrating";
  completedPuzzles += 1;
  completedDisplay.textContent = completedPuzzles;
  puzzleGrid.classList.add("is-complete");
  celebration.hidden = false;
  showFeedback("Great job! You finished the " + currentAnimal.toLowerCase() + "!", true);

  const allComplete = completedPuzzles === ANIMALS.length;
  if (allComplete) {
    stopClock();
  }

  nextPuzzleId = window.setTimeout(() => {
    if (allComplete) {
      finishGame(true);
    } else {
      updateClock();
      if (phase === "celebrating") {
        showPuzzle(fromKeyboard);
      }
    }
  }, CELEBRATION_MS);
}

function placePiece(pieceIndex, slot, fromKeyboard = false) {
  if (!canPlay() || slot.disabled || pieces[pieceIndex].disabled) {
    return;
  }

  const slotIndex = Number(slot.dataset.slot);
  if (pieceIndex !== slotIndex) {
    slot.classList.add("is-wrong");
    showFeedback("Try another spot. You can do it!");
    return;
  }

  slot.disabled = true;
  slot.classList.remove("is-wrong");
  slot.classList.add("is-filled");
  slot.setAttribute("aria-label", POSITIONS[slotIndex] + " piece placed");
  pieces[pieceIndex].hidden = true;
  pieces[pieceIndex].disabled = true;
  setSelection(null);

  filledCount += 1;
  score += POINTS_PER_PIECE;
  scoreDisplay.textContent = score;
  showPieceProgress();

  if (filledCount === POSITIONS.length) {
    completePuzzle(fromKeyboard);
  } else {
    showFeedback("Nice match! Pick another piece.", true);
    if (fromKeyboard) {
      pieceTray.querySelector(".piece:enabled").focus();
    }
  }
}

function finishGame(allComplete) {
  phase = "ended";
  stopClock();
  window.clearTimeout(nextPuzzleId);
  clearDrag();
  setSelection(null);
  slots.forEach((slot) => { slot.disabled = true; });
  pieces.forEach((piece) => { piece.disabled = true; });

  if (helpDialog.open) {
    helpDialog.close();
  }

  resultTitle.textContent = allComplete ? "You did it!" : "Time’s up!";
  resultMessage.textContent = allComplete
    ? "You finished every animal puzzle!"
    : "Every match counts. Ready to try again?";
  finalScore.textContent = score;
  finalCompleted.textContent = completedPuzzles + " / " + ANIMALS.length;
  resultDialog.showModal();
}

function startGame(focusPiece = false) {
  const previousFirst = puzzleOrder[0];
  puzzleOrder = shuffle(ANIMALS);
  if (puzzleOrder[0] === previousFirst) {
    const other = 1 + Math.floor(Math.random() * (puzzleOrder.length - 1));
    [puzzleOrder[0], puzzleOrder[other]] = [puzzleOrder[other], puzzleOrder[0]];
  }

  completedPuzzles = 0;
  score = 0;
  completedDisplay.textContent = completedPuzzles;
  scoreDisplay.textContent = score;
  showTime(ROUND_SECONDS);
  showPuzzle(focusPiece);
}

function slotAt(x, y) {
  const slot = document.elementFromPoint(x, y)?.closest(".puzzle-slot");
  return slot && !slot.disabled ? slot : null;
}

function clearDrag() {
  if (!drag) {
    return;
  }

  const gesture = drag;
  drag = null;
  gesture.preview?.remove();
  gesture.target?.classList.remove("is-drop-target");
  gesture.piece.classList.remove("is-dragging");
  if (gesture.piece.hasPointerCapture(gesture.pointerId)) {
    gesture.piece.releasePointerCapture(gesture.pointerId);
  }
}

function beginDrag(event) {
  const piece = event.target.closest(".piece");
  if (!piece || piece.disabled || drag || !event.isPrimary || event.button !== 0 || !canPlay()) {
    return;
  }

  const bounds = piece.getBoundingClientRect();
  handledDragPiece = null;
  drag = {
    piece,
    index: Number(piece.dataset.piece),
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    offsetX: event.clientX - bounds.left,
    offsetY: event.clientY - bounds.top,
    width: bounds.width,
    height: bounds.height,
    preview: null,
    target: null
  };
  piece.setPointerCapture(event.pointerId);
}

function moveDrag(event) {
  if (drag?.pointerId !== event.pointerId || !canPlay()) {
    return;
  }

  if (!drag.preview) {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 7) {
      return;
    }

    startClock();
    setSelection(drag.index);
    showFeedback(SELECTION_TIP);

    drag.preview = document.createElement("div");
    drag.preview.className = "drag-preview";
    drag.preview.setAttribute("aria-hidden", "true");
    drag.preview.style.width = drag.width + "px";
    drag.preview.style.height = drag.height + "px";
    addArtwork(drag.preview, drag.index);
    game.append(drag.preview);
    drag.piece.classList.add("is-dragging");
  }

  const x = event.clientX - drag.offsetX;
  const y = event.clientY - drag.offsetY;
  drag.preview.style.transform = "translate(" + x + "px, " + y + "px)";
  const target = slotAt(event.clientX, event.clientY);
  if (target !== drag.target) {
    drag.target?.classList.remove("is-drop-target");
    target?.classList.add("is-drop-target");
    drag.target = target;
  }
}

function dropPiece(event) {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }

  const gesture = drag;
  const slot = gesture.preview ? slotAt(event.clientX, event.clientY) : null;
  clearDrag();

  if (gesture.preview) {
    handledDragPiece = gesture.piece;
    if (slot) {
      placePiece(gesture.index, slot);
    }
  }
}

function cancelDrag(event) {
  if (drag?.pointerId === event.pointerId) {
    clearDrag();
  }
}

pieceTray.addEventListener("pointerdown", beginDrag);
pieceTray.addEventListener("pointermove", moveDrag);
pieceTray.addEventListener("pointerup", dropPiece);
pieceTray.addEventListener("pointercancel", cancelDrag);
pieceTray.addEventListener("lostpointercapture", cancelDrag);

pieceTray.addEventListener("click", (event) => {
  const piece = event.target.closest(".piece");
  if (!piece || piece.disabled) {
    return;
  }
  if (piece === handledDragPiece && event.detail > 0) {
    handledDragPiece = null;
    return;
  }
  if (!canPlay()) {
    return;
  }

  startClock();
  const index = Number(piece.dataset.piece);
  setSelection(index === selectedPiece ? null : index);
  showFeedback(selectedPiece === null ? DEFAULT_TIP : SELECTION_TIP);
  if (selectedPiece !== null && event.detail === 0) {
    slots.find((slot) => !slot.disabled).focus();
  }
});

puzzleGrid.addEventListener("click", (event) => {
  const slot = event.target.closest(".puzzle-slot");
  if (!slot || !canPlay()) {
    return;
  }

  if (selectedPiece === null) {
    showFeedback("Pick a puzzle piece first.");
  } else {
    placePiece(selectedPiece, slot, event.detail === 0);
  }
});

puzzleGrid.addEventListener("animationend", (event) => {
  if (event.animationName === "wiggle") {
    event.target.classList.remove("is-wrong");
  }
});

helpButton.addEventListener("click", () => {
  helpDialog.showModal();
});

resultDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
});

playAgain.addEventListener("click", (event) => {
  resultDialog.close();
  startGame(event.detail === 0);
});

document.getElementById("puzzle-total").textContent = ANIMALS.length;
startGame();
