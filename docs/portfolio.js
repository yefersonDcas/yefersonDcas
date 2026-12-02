const account = "yefersonDcas";
const repositoriesUrl = `https://github.com/${account}?tab=repositories`;
const repositoryList = document.querySelector(".repositories");
const repositoryStatus = document.querySelector(".repository-status");

const hero = document.querySelector(".hero");
const motionToggle = document.querySelector(".motion-control");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

function centerArtwork() {
  hero.style.removeProperty("--scene-x");
  hero.style.removeProperty("--scene-y");
}

function setMotion(enabled) {
  document.body.dataset.motion = enabled ? "on" : "off";
  motionToggle.textContent = enabled ? "Pausar movimiento" : "Activar movimiento";

  if (!enabled) centerArtwork();
}

setMotion(!motionPreference.matches);
motionToggle.hidden = false;
motionToggle.addEventListener("click", () => setMotion(document.body.dataset.motion === "off"));
motionPreference.addEventListener("change", (event) => setMotion(!event.matches));
hero.addEventListener("pointerleave", centerArtwork);
hero.addEventListener("pointermove", (event) => {
  if (document.body.dataset.motion !== "on" || !finePointer.matches) return;

  const bounds = hero.getBoundingClientRect();
  const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
  const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;

  hero.style.setProperty("--scene-x", `${horizontal * -22}px`);
  hero.style.setProperty("--scene-y", `${vertical * -16}px`);
});

function showRepositoryStatus(message) {
  const link = document.createElement("a");
  link.className = "text-link";
  link.href = repositoriesUrl;
  link.textContent = "Ver repositorios en GitHub";
  repositoryStatus.replaceChildren(message + " ", link);
}

function createRepositoryCard(repository) {
  const card = document.createElement("li");
  card.className = "repository";

  const title = document.createElement("h4");
  const link = document.createElement("a");
  link.className = "text-link";
  link.href = `https://github.com/${account}/${encodeURIComponent(repository.name)}`;
  link.textContent = repository.name;
  title.append(link);
  card.append(title);

  if (repository.description) {
    const description = document.createElement("p");
    description.className = "repository-description";
    description.textContent = repository.description;
    card.append(description);
  }

  if (repository.language) {
    const language = document.createElement("p");
    language.className = "repository-language";
    language.textContent = repository.language;
    card.append(language);
  }

  return card;
}

async function loadRepositories() {
  repositoryStatus.textContent = "Cargando repositorios…";
  const apiUrl = `https://api.github.com/users/${account}/repos?type=owner&sort=pushed&direction=desc&per_page=100`;

  try {
    const response = await fetch(apiUrl, { signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error(`GitHub respondió con el estado ${response.status}`);

    const repositories = await response.json();
    const projects = repositories
      .filter((repo) => !repo.fork && !repo.archived && repo.name.toLowerCase() !== account.toLowerCase())
      .slice(0, 6);

    if (!projects.length) {
      showRepositoryStatus("No hay otros proyectos públicos recientes para mostrar.");
      return;
    }

    repositoryList.replaceChildren(...projects.map(createRepositoryCard));
    repositoryList.hidden = false;
    repositoryStatus.textContent = `${projects.length} ${projects.length === 1 ? "repositorio disponible" : "repositorios disponibles"}.`;
    repositoryStatus.classList.add("visually-hidden");
  } catch {
    showRepositoryStatus("La lista de repositorios no está disponible en este momento.");
  }
}

loadRepositories();
