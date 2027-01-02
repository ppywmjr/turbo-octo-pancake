import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Page object for the admin area (/admin — course list, video manager,
 * video library). Real-backend mode only for now: the mock server has no
 * /admin endpoints (see admin-video-management.spec.ts).
 *
 * The video manager is draft-based: rows mutate locally until "Save changes"
 * applies the whole draft, so most journeys follow
 * mutate → assert draft → save → reload → assert persisted.
 */
export class AdminPage {
  readonly page: Page

  constructor(page: Page) {
    this.page = page
  }

  // ── Navigation ──────────────────────────────────────────────────────────

  /** The admin course list. */
  async gotoCourses(): Promise<void> {
    await this.page.goto('/admin')
  }

  /** The video library. */
  async gotoLibrary(): Promise<void> {
    await this.page.goto('/admin/videos')
  }

  /** The admin shell's nav (rendered only past the super-admin gate). */
  adminNav(): Locator {
    return this.page.getByRole('navigation', { name: 'Admin' })
  }

  // ── Course list ──────────────────────────────────────────────────────────

  /** A course row on the list (scoped by its title heading). */
  courseRow(name: string): Locator {
    return this.page
      .locator('li')
      .filter({ has: this.page.getByRole('heading', { name, exact: true }) })
  }

  /** The "Edit course" link inside a course row. */
  editCourseLink(name: string): Locator {
    return this.courseRow(name).getByRole('link', { name: 'Edit course' })
  }

  /** Open a course's edit page (details form + video manager) from the list. */
  async openCourse(name: string): Promise<void> {
    await this.editCourseLink(name).click()
    await expect(this.videoList()).toBeVisible()
  }

  /** A course row's status badge (Draft / Unlisted / Free). */
  courseRowBadge(name: string, badge: 'Draft' | 'Unlisted' | 'Free'): Locator {
    return this.courseRow(name).getByText(badge, { exact: true })
  }

  // ── Course creation (/admin → /admin/courses/new) ─────────────────────

  /** The "Create course" button on the admin course list. */
  createCourseLink(): Locator {
    return this.page.getByRole('link', { name: 'Create course' })
  }

  /** Open the create form from the list and wait for the new-course page. */
  async openCreateForm(): Promise<void> {
    await this.createCourseLink().click()
    await expect(this.page.getByRole('heading', { name: 'New course' })).toBeVisible()
  }

  /** The create form's submit button (the list's link has the same name —
   *  scoped to the "Course details" region the create form renders). */
  createCourseButton(): Locator {
    return this.courseDetailsSection().getByRole('button', { name: /Create course|Creating/ })
  }

  /** The details/create form's title input. */
  titleInput(): Locator {
    return this.courseDetailsSection().getByLabel('Course title')
  }

  /** The Unlisted switch (present on both the details and create forms). */
  unlistedCheckbox(): Locator {
    return this.courseDetailsSection().getByLabel('Unlisted')
  }

  /** The "Course sort order" number input (present on both forms). */
  sortOrderInput(): Locator {
    return this.courseDetailsSection().getByLabel('Course sort order')
  }

  /** The explanatory hint under the sort order input. */
  sortOrderHint(): Locator {
    return this.courseDetailsSection().getByText(/Controls the order courses appear/)
  }

  /** The "publish first" hint shown while the course is a draft. */
  unlistedHint(): Locator {
    return this.courseDetailsSection().getByText(/Publish the course first/)
  }

  /** The inline confirm panel shown before a listed course is hidden. */
  unlistedConfirmDialog(): Locator {
    return this.page.getByRole('alertdialog', { name: 'Confirm unlisting' })
  }

  /** The read-only direct-link input (published courses only). */
  directLinkInput(): Locator {
    return this.courseDetailsSection().getByLabel('Direct link')
  }

  // ── Video manager ────────────────────────────────────────────────────────

  /** The ordered course-video list. */
  videoList(): Locator {
    return this.page.getByRole('list', { name: 'Course videos' })
  }

  /** A manager row, scoped by its (unique) video title. */
  videoRow(title: string): Locator {
    return this.videoList().locator('li').filter({ hasText: title })
  }

  /** The row titles in DOM order — the manager's core assertion surface. */
  async videoTitles(): Promise<string[]> {
    const rows = this.videoList().locator('li')
    const count = await rows.count()
    const titles: string[] = []
    for (let i = 0; i < count; i++) {
      titles.push(
        ((await rows.nth(i).locator('span.truncate').first().textContent()) ?? '').trim(),
      )
    }
    return titles
  }

  moveUp(title: string): Locator {
    return this.page.getByRole('button', { name: `Move ${title} up` })
  }

  moveDown(title: string): Locator {
    return this.page.getByRole('button', { name: `Move ${title} down` })
  }

  async clickMoveDown(title: string): Promise<void> {
    await this.moveDown(title).click()
  }

  /** Pointer-drag a row's handle down by ~one row (dnd-kit, 5px activation). */
  async dragRowDown(title: string): Promise<void> {
    const handle = this.page.getByRole('button', { name: `Reorder ${title}` })
    await handle.scrollIntoViewIfNeeded()
    const box = await handle.boundingBox()
    if (!box) throw new Error(`Drag handle for "${title}" has no bounding box`)
    const startX = box.x + box.width / 2
    const startY = box.y + box.height / 2
    await this.page.mouse.move(startX, startY)
    await this.page.mouse.down()
    // Steps keep the pointer moving past dnd-kit's 5px activation distance.
    await this.page.mouse.move(startX, startY + 90, { steps: 12 })
    await this.page.waitForTimeout(150) // let the sortable settle
    await this.page.mouse.up()
    // dnd-kit keeps a pointer listener attached for a few hundred ms after
    // the drop and calls preventDefault() on pointerdown, which suppresses
    // the compatibility `click` event — an immediate click on any button
    // (e.g. Save) would be silently swallowed. Waiting out the cleanup
    // window makes post-drag interactions deterministic (verified empirically).
    await this.page.waitForTimeout(500)
  }

  detach(title: string): Locator {
    return this.videoRow(title).getByRole('button', { name: 'Detach' })
  }

  async clickDetach(title: string): Promise<void> {
    await this.detach(title).click()
  }

  setTeaser(title: string): Locator {
    return this.videoRow(title).getByRole('button', { name: 'Set teaser' })
  }

  unsetTeaser(title: string): Locator {
    return this.videoRow(title).getByRole('button', { name: 'Unset teaser' })
  }

  /** A row's "New"/"Teaser" badge (exact text — avoids matching the url). */
  rowBadge(title: string, badge: 'New' | 'Teaser'): Locator {
    return this.videoRow(title).getByText(badge, { exact: true })
  }

  /**
   * The video manager region. The course page also renders the CourseDetails
   * form with its own Save/Discard/"Unsaved changes" controls, so the
   * toolbar locators below are scoped here to stay unambiguous.
   */
  videoManagerSection(): Locator {
    return this.page.getByRole('region', { name: 'Video manager' })
  }

  // Toolbar.
  addExistingButton(): Locator {
    return this.page.getByRole('button', { name: 'Add existing video' })
  }

  addNewButton(): Locator {
    return this.page.getByRole('button', { name: 'Add new video' })
  }

  discardButton(): Locator {
    return this.videoManagerSection().getByRole('button', { name: 'Discard' })
  }

  saveButton(): Locator {
    return this.videoManagerSection().getByRole('button', { name: /Save changes|Saved|Saving/ })
  }

  unsavedChanges(): Locator {
    return this.videoManagerSection().getByText('Unsaved changes')
  }

  /** Click Save and wait until the draft is committed (button flips to Saved). */
  async save(): Promise<void> {
    await this.saveButton().click()
    await expect(this.saveButton()).toHaveText('Saved', { timeout: 30_000 })
  }

  // ── Add-existing-video modal ─────────────────────────────────────────────

  modalSearchInput(): Locator {
    return this.page.getByLabel('Search videos by title')
  }

  /** A result row inside the open modal (scoped to the dialog — the manager's
   *  <li> rows also carry the listitem role, but never contain an unattached
   *  video's title). */
  modalResult(title: string): Locator {
    return this.page
      .getByRole('dialog')
      .getByRole('listitem')
      .filter({ hasText: title })
  }

  /** Type into the modal search and wait for the debounced result row. */
  async searchLibrary(term: string, resultTitle: string): Promise<void> {
    await this.modalSearchInput().fill(term)
    await expect(this.modalResult(resultTitle)).toBeVisible({ timeout: 10_000 })
  }

  /** Click the exact "Add" button on a modal result row. */
  async addResultToDraft(title: string): Promise<void> {
    await this.modalResult(title).getByRole('button', { name: 'Add', exact: true }).click()
  }

  // ── Add-new-video modal ──────────────────────────────────────────────────

  newVideoTitleInput(): Locator {
    return this.page.getByLabel('Title', { exact: true })
  }

  newVideoUrlInput(): Locator {
    return this.page.getByLabel('Video URL', { exact: true })
  }

  thumbnailPreview(): Locator {
    return this.page.getByAltText('Thumbnail preview')
  }

  addToDraftButton(): Locator {
    return this.page.getByRole('button', { name: 'Add to draft' })
  }

  // ── Video library ────────────────────────────────────────────────────────

  librarySearchInput(): Locator {
    return this.page.locator('input[name="q"]')
  }

  detachedCheckbox(): Locator {
    return this.page.locator('input[name="detached"]')
  }

  filterButton(): Locator {
    return this.page.getByRole('button', { name: 'Filter' })
  }

  /** A library row, scoped by its (unique) video title. */
  libraryRow(title: string): Locator {
    return this.page.locator('li').filter({ hasText: title })
  }

  editButton(title: string): Locator {
    return this.libraryRow(title).getByRole('button', { name: 'Edit' })
  }

  /** A library row's "Detached" badge. */
  libraryDetachedBadge(title: string): Locator {
    return this.libraryRow(title).getByText('Detached', { exact: true })
  }

  // ── Course details form (above the video manager) ───────────────────────

  /** The "Course details" section on /admin/courses/[id]. */
  courseDetailsSection(): Locator {
    return this.page.getByRole('region', { name: 'Course details' })
  }

  detailsDescriptionInput(): Locator {
    return this.courseDetailsSection().getByLabel('Course description')
  }

  publishedCheckbox(): Locator {
    return this.courseDetailsSection().getByLabel('Published')
  }

  detailsSaveButton(): Locator {
    return this.courseDetailsSection().getByRole('button', { name: /Save details|Saved|Saving/ })
  }

  detailsNotice(): Locator {
    return this.courseDetailsSection().getByText('Course details saved.')
  }

  /**
   * Click Save details and wait for the save to complete (button flips back
   * to "Saved") AND the saved notice to show. Waiting on the notice alone
   * would pass instantly on a second save, since the first save's notice is
   * still on screen.
   */
  async saveDetails(): Promise<void> {
    await this.detailsSaveButton().click()
    await expect(this.detailsSaveButton()).toHaveText('Saved', { timeout: 30_000 })
    await expect(this.detailsNotice()).toBeVisible({ timeout: 30_000 })
  }

  /** The publish confirmation panel shown before a draft goes live (D5). */
  publishConfirmDialog(): Locator {
    return this.page.getByRole('alertdialog', { name: 'Confirm publishing' })
  }

  // ── Per-row video edit modal (existing videos, D6) ─────────────────────

  /** A manager row's Edit button (aria-label "Edit {title}"). */
  editVideoButton(title: string): Locator {
    return this.page.getByRole('button', { name: `Edit ${title}`, exact: true })
  }

  editVideoDialog(): Locator {
    return this.page.getByRole('dialog')
  }

  /** Open a row's edit modal, change the title, and confirm into the draft. */
  async renameVideoInDraft(from: string, to: string): Promise<void> {
    await this.editVideoButton(from).click()
    const dialog = this.editVideoDialog()
    await dialog.getByLabel('Title', { exact: true }).fill(to)
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  }
}