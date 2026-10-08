// Created: 2026-10-08 10:39:32
const STORAGE_KEY = "week04_todos";

const CATEGORY_LABELS = { work: "업무", personal: "개인", study: "공부" };

// Checked in this order; first category with a matching keyword wins.
const CATEGORY_KEYWORDS = {
  work: ["회의", "업무", "보고서", "프로젝트", "미팅", "발표", "메일", "출장", "계약", "회사", "기획서"],
  personal: ["장보기", "청소", "빨래", "운동", "병원", "약속", "가족", "친구", "여행", "쇼핑", "집안일"],
  study: ["공부", "시험", "강의", "과제", "수업", "논문", "스터디", "학습", "자격증"],
};

function detectCategory(title) {
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((keyword) => title.includes(keyword))) return category;
  }
  return null;
}

// Shown only on a genuinely fresh start (no localStorage entry yet)
// so the app isn't empty the very first time it's opened.
const SAMPLE_TODOS = [
  { id: "sample-1", title: "프로젝트 기획서 작성", category: "work", completed: false, createdAt: Date.now() },
  { id: "sample-2", title: "장보기", category: "personal", completed: false, createdAt: Date.now() },
  { id: "sample-3", title: "자바스크립트 강의 듣기", category: "study", completed: true, createdAt: Date.now() },
];

function loadTodos() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return SAMPLE_TODOS;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTodos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

let todos = loadTodos();
let editingId = null;
let currentFilter = "all";

const form = document.getElementById("todo-form");
const textInput = document.getElementById("todo-text");
const categorySelect = document.getElementById("todo-category");
const listEl = document.getElementById("todo-list");
const filtersEl = document.getElementById("filters");
const progressFillEl = document.getElementById("progress-fill");
const progressLabelEl = document.getElementById("progress-label");

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function addTodo(title, category) {
  todos.push({
    id: createId(),
    title,
    category,
    completed: false,
    createdAt: Date.now(),
  });
  saveTodos();
  render();
}

function updateTodo(id, title, category) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;
  todo.title = title;
  todo.category = category;
  saveTodos();
  render();
}

function deleteTodo(id) {
  todos = todos.filter((t) => t.id !== id);
  saveTodos();
  render();
}

function toggleComplete(id) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  saveTodos();
  render();
}

function createItemElement(todo) {
  const li = document.createElement("li");
  li.className = "todo-item" + (todo.completed ? " completed" : "");

  if (editingId === todo.id) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = todo.title;

    const select = document.createElement("select");
    for (const [value, label] of Object.entries(CATEGORY_LABELS)) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      if (value === todo.category) option.selected = true;
      select.appendChild(option);
    }

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "저장";
    saveBtn.addEventListener("click", () => {
      const newTitle = input.value.trim();
      if (!newTitle) return;
      editingId = null;
      updateTodo(todo.id, newTitle, select.value);
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "취소";
    cancelBtn.addEventListener("click", () => {
      editingId = null;
      render();
    });

    li.append(input, select, saveBtn, cancelBtn);
    return li;
  }

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = todo.completed;
  checkbox.addEventListener("change", () => toggleComplete(todo.id));

  const title = document.createElement("span");
  title.className = "todo-text";
  title.textContent = todo.title;

  const tag = document.createElement("span");
  tag.className = `category-tag ${todo.category}`;
  tag.textContent = CATEGORY_LABELS[todo.category];

  const actions = document.createElement("span");
  actions.className = "todo-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.textContent = "수정";
  editBtn.addEventListener("click", () => {
    editingId = todo.id;
    render();
  });

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.textContent = "삭제";
  deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

  actions.append(editBtn, deleteBtn);
  li.append(checkbox, title, tag, actions);
  return li;
}

function renderProgress() {
  const total = todos.length;
  if (total === 0) {
    progressFillEl.style.width = "0%";
    progressLabelEl.textContent = "등록된 할 일이 없습니다";
    return;
  }
  const done = todos.filter((t) => t.completed).length;
  const percent = Math.round((done / total) * 100);
  progressFillEl.style.width = `${percent}%`;
  progressLabelEl.textContent = `${done} / ${total} 완료 (${percent}%)`;
}

function render() {
  renderProgress();

  const visibleTodos = (
    currentFilter === "all"
      ? todos
      : todos.filter((t) => t.category === currentFilter)
  )
    // Completed items sink to the bottom; Array#sort is stable, so
    // relative order within each group (completed/incomplete) is
    // preserved.
    .slice()
    .sort((a, b) => Number(a.completed) - Number(b.completed));

  listEl.innerHTML = "";
  if (visibleTodos.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "할일이 없습니다.";
    listEl.appendChild(empty);
  } else {
    for (const todo of visibleTodos) {
      listEl.appendChild(createItemElement(todo));
    }
  }

  for (const btn of filtersEl.querySelectorAll(".filter-btn")) {
    btn.classList.toggle("active", btn.dataset.filter === currentFilter);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = textInput.value.trim();
  if (!title) return;
  addTodo(title, categorySelect.value);
  textInput.value = "";
  textInput.focus();
});

// Auto-suggest a category as the user types; they can still override
// the dropdown manually before submitting.
textInput.addEventListener("input", () => {
  const detected = detectCategory(textInput.value);
  if (detected) categorySelect.value = detected;
});

filtersEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".filter-btn");
  if (!btn) return;
  currentFilter = btn.dataset.filter;
  render();
});

render();
