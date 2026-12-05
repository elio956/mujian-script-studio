(() => {
  "use strict";

  function makeButton(className, text, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    if (label) {
      button.setAttribute("aria-label", label);
      button.title = label;
    }
    return button;
  }

  function create(gallery, { onDelete, onRename, onMove }) {
    let openCard;
    let renamingId;
    let draggedCard;
    let dropCard;

    const cards = () => [...gallery.querySelectorAll(".image-library-card")];
    const focusTile = (id) => cards().find((card) => card.dataset.imageId === id)
      ?.querySelector(".asset-tile")?.focus({ preventScroll: true });

    const menu = document.createElement("div");
    menu.className = "image-library-menu";
    menu.hidden = true;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "图片选项");
    const renameAction = makeButton("", "重命名");
    const earlierAction = makeButton("", "前移");
    const laterAction = makeButton("", "后移");
    renameAction.dataset.action = "rename";
    for (const item of [renameAction, earlierAction, laterAction]) {
      item.setAttribute("role", "menuitem");
      item.tabIndex = -1;
      menu.append(item);
    }

    const dialog = document.createElement("dialog");
    dialog.className = "image-library-rename-dialog";
    dialog.setAttribute("aria-labelledby", "image-library-rename-title");
    dialog.innerHTML = `
      <form>
        <h2 id="image-library-rename-title">重命名图片</h2>
        <label for="image-library-name">图片名称</label>
        <input id="image-library-name" name="name" type="text" maxlength="90" required>
        <div class="image-library-rename-actions">
          <button type="button" class="button button-light">取消</button>
          <button type="submit" class="button button-solid">保存</button>
        </div>
      </form>
    `;
    const form = dialog.querySelector("form");
    const nameInput = form.elements.namedItem("name");
    document.body.append(menu, dialog);

    function closeMenu(restoreFocus = false) {
      const card = openCard;
      if (!card) return;
      openCard = undefined;
      menu.hidden = true;
      card.querySelector(".image-library-more").setAttribute("aria-expanded", "false");
      if (restoreFocus) focusTile(card.dataset.imageId);
    }

    function openMenu(card, x, y) {
      closeMenu();
      const pictureCards = cards();
      const index = pictureCards.indexOf(card);
      earlierAction.disabled = index === 0;
      laterAction.disabled = index === pictureCards.length - 1;
      openCard = card;
      card.querySelector(".image-library-more").setAttribute("aria-expanded", "true");
      menu.hidden = false;
      menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - menu.offsetWidth - 6))}px`;
      menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - menu.offsetHeight - 6))}px`;
      renameAction.focus({ preventScroll: true });
    }

    renameAction.addEventListener("click", () => {
      const card = openCard;
      if (!card || !gallery.contains(card)) {
        closeMenu();
        return;
      }
      renamingId = card.dataset.imageId;
      nameInput.value = card.querySelector(".asset-label").textContent;
      nameInput.setCustomValidity("");
      closeMenu();
      dialog.showModal();
      nameInput.select();
    });

    function finishRename() {
      const id = renamingId;
      renamingId = undefined;
      dialog.close();
      return id;
    }
    form.querySelector(".button-light").addEventListener("click", () => focusTile(finishRename()));
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      focusTile(finishRename());
    });
    nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.setCustomValidity("请输入图片名称。");
        nameInput.reportValidity();
        return;
      }
      const id = finishRename();
      onRename(id, name);
      focusTile(id);
    });

    function moveFromMenu(offset, placement) {
      const card = openCard;
      if (!card) return;
      const pictureCards = cards();
      const index = pictureCards.indexOf(card);
      const target = index < 0 ? undefined : pictureCards[index + offset];
      closeMenu();
      if (!target) return;
      onMove(card.dataset.imageId, target.dataset.imageId, placement);
      focusTile(card.dataset.imageId);
    }
    earlierAction.addEventListener("click", () => moveFromMenu(-1, "before"));
    laterAction.addEventListener("click", () => moveFromMenu(1, "after"));
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const items = [...menu.querySelectorAll("button:not(:disabled)")];
      const current = items.indexOf(document.activeElement);
      const offset = event.key === "ArrowDown" ? 1 : -1;
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
        : (current + offset + items.length) % items.length;
      items[next].focus({ preventScroll: true });
    });
    document.addEventListener("pointerdown", (event) => {
      if (openCard && !menu.contains(event.target) && !openCard.contains(event.target)) closeMenu();
    });
    document.addEventListener("focusin", (event) => {
      if (openCard && !menu.contains(event.target) && !openCard.contains(event.target)) closeMenu();
    });
    window.addEventListener("scroll", () => closeMenu(), true);
    window.addEventListener("resize", () => closeMenu());

    function showDrop(card, placement) {
      if (dropCard && dropCard !== card) delete dropCard.dataset.imageDrop;
      dropCard = card;
      if (dropCard) dropCard.dataset.imageDrop = placement;
    }

    function clearDrag() {
      showDrop();
      draggedCard?.classList.remove("is-dragging");
      draggedCard = undefined;
    }

    function dropTarget(event) {
      if (!draggedCard || !gallery.contains(draggedCard)) return;
      const card = event.target.closest(".image-library-card");
      if (!card || card === draggedCard || card.parentElement !== gallery) return;
      const bounds = card.getBoundingClientRect();
      return { card, placement: event.clientX < bounds.left + bounds.width / 2 ? "before" : "after" };
    }

    gallery.addEventListener("dragover", (event) => {
      const target = dropTarget(event);
      showDrop(target?.card, target?.placement);
      if (!target || !event.dataTransfer) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    });
    gallery.addEventListener("dragleave", (event) => {
      if (!(event.relatedTarget instanceof Node) || !gallery.contains(event.relatedTarget)) showDrop();
    });
    gallery.addEventListener("drop", (event) => {
      const target = dropTarget(event);
      if (!target) return;
      event.preventDefault();
      const id = draggedCard.dataset.imageId;
      clearDrag();
      onMove(id, target.card.dataset.imageId, target.placement);
      focusTile(id);
    });

    function createCard(image, tile) {
      const card = document.createElement("div");
      card.className = "image-library-card";
      card.dataset.imageId = image.id;
      const remove = makeButton("image-library-delete", "×", `删除${image.name}`);
      const more = makeButton("image-library-more", "⋯", `${image.name}的选项`);
      more.setAttribute("aria-haspopup", "menu");
      more.setAttribute("aria-expanded", "false");
      remove.addEventListener("click", () => {
        closeMenu();
        const index = cards().indexOf(card);
        onDelete(image.id);
        if (!card.isConnected) {
          const remaining = cards();
          const next = remaining[Math.min(index, remaining.length - 1)];
          if (next) focusTile(next.dataset.imageId);
        }
      });
      more.addEventListener("click", () => {
        if (openCard === card) {
          closeMenu();
          return;
        }
        const bounds = more.getBoundingClientRect();
        openMenu(card, bounds.left, bounds.bottom + 4);
      });
      card.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openMenu(card, event.clientX, event.clientY);
      });
      card.addEventListener("keydown", (event) => {
        if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
        event.preventDefault();
        const bounds = card.getBoundingClientRect();
        openMenu(card, bounds.left, bounds.top);
      });
      tile.draggable = true;
      tile.querySelector("img").draggable = false;
      tile.addEventListener("dragstart", (event) => {
        if (!event.dataTransfer) return;
        closeMenu();
        draggedCard = card;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-mujian-image", image.id);
        card.classList.add("is-dragging");
      });
      tile.addEventListener("dragend", clearDrag);
      card.append(tile, remove, more);
      return card;
    }

    return { createCard };
  }

  window.MujianImageLibrary = { create };
})();
