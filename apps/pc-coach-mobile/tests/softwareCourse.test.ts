import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OS_TRACK_DESCRIPTORS,
  SOFTWARE_DOWNLOAD_CHANNELS,
  applySoftwareAction,
  countCompletedOsTracks,
  createInitialSoftwareCourseState,
  getSoftwareCourseCompletion,
} from '../src/domain/softwareCourse.ts';

test('Case A: shortcut removal != uninstall, restore works as correction drill, quiz does not gate completion', () => {
  let s = createInitialSoftwareCourseState();
  assert.equal(getSoftwareCourseCompletion(s).caseAComplete, false);

  // Cannot move shortcut before picking it
  s = applySoftwareAction(s, { type: 'move-shortcut-to-bin' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseA.shortcutStatus, 'desktop');

  // Wrong action on app list does not remove app or mark complete
  s = applySoftwareAction(s, { type: 'wrong-remove-app-icon' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseA.appStatus, 'installed');

  // Comprehension quiz alone NEVER completes Case A
  s = applySoftwareAction(s, { type: 'answer-quiz', answer: 'still-installed' });
  assert.equal(getSoftwareCourseCompletion(s).caseAComplete, false);

  // Pick -> Bin
  s = applySoftwareAction(s, { type: 'pick-shortcut' });
  assert.equal(s.caseA.shortcutStatus, 'picked');
  s = applySoftwareAction(s, { type: 'move-shortcut-to-bin' });
  assert.equal(s.caseA.shortcutStatus, 'recycle-bin');
  assert.equal(s.caseA.appStatus, 'installed');
  assert.equal(getSoftwareCourseCompletion(s).caseAComplete, false);

  // Restore drill brings it back, then put in bin again
  s = applySoftwareAction(s, { type: 'restore-shortcut' });
  assert.equal(s.caseA.shortcutStatus, 'restored');
  s = applySoftwareAction(s, { type: 'pick-shortcut' });
  s = applySoftwareAction(s, { type: 'move-shortcut-to-bin' });
  assert.equal(s.caseA.shortcutStatus, 'recycle-bin');

  // Uninstall app -> marks bin entry invalidated & completes Case A
  s = applySoftwareAction(s, { type: 'request-uninstall' });
  assert.equal(s.caseA.uninstallConfirmOpen, true);
  s = applySoftwareAction(s, { type: 'confirm-uninstall' });
  assert.equal(s.caseA.appStatus, 'uninstalled');
  assert.equal(s.caseA.binEntryStatus, 'invalidated');
  assert.equal(getSoftwareCourseCompletion(s).caseAComplete, true);

  // Clean invalidated entry & reset
  s = applySoftwareAction(s, { type: 'clean-invalid-entry' });
  assert.equal(s.caseA.binEntryStatus, 'cleaned');
  s = applySoftwareAction(s, { type: 'reset-case-a' });
  assert.equal(getSoftwareCourseCompletion(s).caseAComplete, false);
  assert.equal(s.caseA.shortcutStatus, 'desktop');
});

test('Case B: startup repair order, USB obstruction block, help safety exit, and step-back/reset', () => {
  let s = createInitialSoftwareCourseState();
  s = applySoftwareAction(s, { type: 'select-case', caseId: 'case-b' });

  // Out-of-order repair before power on is blocked
  s = applySoftwareAction(s, { type: 'run-startup-repair' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseB.powerOn, false);

  // Power on -> optional error card does NOT advance completion
  s = applySoftwareAction(s, { type: 'press-power' });
  assert.equal(s.caseB.screen, 'boot-error');
  s = applySoftwareAction(s, { type: 'toggle-error-card' });
  assert.equal(s.caseB.errorCardExpanded, true);
  assert.equal(s.caseB.screen, 'boot-error');

  // Help safety exit preserves state chain
  s = applySoftwareAction(s, { type: 'toggle-help' });
  assert.equal(s.caseB.helpVisible, true);
  assert.equal(s.caseB.screen, 'boot-error');

  // Advanced options -> Startup repair -> fails preset
  s = applySoftwareAction(s, { type: 'open-advanced-options' });
  s = applySoftwareAction(s, { type: 'run-startup-repair' });
  assert.equal(s.caseB.screen, 'startup-repair-failed');
  assert.equal(s.caseB.repairAttempted, true);

  // Restart while USB is still plugged must fail and keep screen unchanged
  s = applySoftwareAction(s, { type: 'restart-pc' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseB.screen, 'startup-repair-failed');

  // Unplug USB -> Restart -> Normal boot -> Recovered
  s = applySoftwareAction(s, { type: 'unplug-usb' });
  assert.equal(s.caseB.usbInserted, false);
  s = applySoftwareAction(s, { type: 'restart-pc' });
  assert.equal(s.caseB.screen, 'boot-menu');
  s = applySoftwareAction(s, { type: 'select-normal-boot' });
  assert.equal(s.caseB.screen, 'recovered');
  assert.equal(getSoftwareCourseCompletion(s).caseBComplete, true);

  // Step back & reset
  s = applySoftwareAction(s, { type: 'step-back-case-b' });
  assert.equal(s.caseB.screen, 'boot-menu');
  assert.equal(getSoftwareCourseCompletion(s).caseBComplete, false);
  s = applySoftwareAction(s, { type: 'reset-case-b' });
  assert.equal(s.caseB.powerOn, false);
  assert.equal(s.caseB.usbInserted, true);
});

test('Case C: virtual doc save validation, memory file list, and post-save edit dirty tracking', () => {
  let s = createInitialSoftwareCourseState();
  s = applySoftwareAction(s, { type: 'select-case', caseId: 'case-c' });
  assert.equal(s.caseC.dirty, true);
  assert.equal(getSoftwareCourseCompletion(s).caseCComplete, false);

  // Reject empty filename or empty content
  s = applySoftwareAction(s, { type: 'open-save-dialog' });
  s = applySoftwareAction(s, { type: 'set-filename', fileName: '   ' });
  s = applySoftwareAction(s, { type: 'confirm-save' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseC.virtualFiles.length, 0);

  // Valid save
  s = applySoftwareAction(s, { type: 'select-folder', folder: '学习笔记' });
  s = applySoftwareAction(s, { type: 'set-filename', fileName: 'week1.txt' });
  s = applySoftwareAction(s, { type: 'confirm-save' });
  assert.equal(s.caseC.dirty, false);
  assert.equal(s.caseC.hasSavedOnce, true);
  assert.equal(s.caseC.virtualFiles.length, 1);
  assert.equal(s.caseC.virtualFiles[0].folder, '学习笔记');
  assert.equal(getSoftwareCourseCompletion(s).caseCComplete, false);

  // Modify after save -> dirty turns true -> Case C completes
  s = applySoftwareAction(s, { type: 'edit-doc', content: '修改了一个词' });
  assert.equal(s.caseC.dirty, true);
  assert.equal(getSoftwareCourseCompletion(s).caseCComplete, true);

  // Unknown skip bypass does not mutate state
  const before = s;
  const after = applySoftwareAction(s, {
    type: 'skip',
  } as unknown as Parameters<typeof applySoftwareAction>[1]);
  assert.equal(after, before);
});

test('Case D: multi-OS tracks require shortcut + uninstall across >=2 tracks', () => {
  let s = createInitialSoftwareCourseState();
  assert.equal(getSoftwareCourseCompletion(s).totalCases, 6);
  assert.equal(getSoftwareCourseCompletion(s).completedCount, 0);
  assert.ok(OS_TRACK_DESCRIPTORS.windows && OS_TRACK_DESCRIPTORS.android && OS_TRACK_DESCRIPTORS.ios);

  s = applySoftwareAction(s, { type: 'select-case', caseId: 'case-d' });
  assert.equal(s.activeCase, 'case-d');

  // Completing only 1 track (shortcut + uninstall on Windows) is insufficient
  s = applySoftwareAction(s, { type: 'select-os-track', track: 'windows' });
  s = applySoftwareAction(s, { type: 'practice-os-shortcut' });
  assert.equal(countCompletedOsTracks(s.caseD), 0);
  s = applySoftwareAction(s, { type: 'practice-os-uninstall' });
  assert.equal(countCompletedOsTracks(s.caseD), 1);
  assert.equal(getSoftwareCourseCompletion(s).caseDComplete, false);

  // Switch to Android: shortcut alone does not complete 2nd track
  s = applySoftwareAction(s, { type: 'select-os-track', track: 'android' });
  s = applySoftwareAction(s, { type: 'practice-os-shortcut' });
  assert.equal(countCompletedOsTracks(s.caseD), 1);
  assert.equal(getSoftwareCourseCompletion(s).caseDComplete, false);

  // Complete Android uninstall -> 2 tracks done -> Case D complete
  s = applySoftwareAction(s, { type: 'practice-os-uninstall' });
  assert.equal(countCompletedOsTracks(s.caseD), 2);
  assert.equal(getSoftwareCourseCompletion(s).caseDComplete, true);

  // Optional 3rd track (iOS) still works and reset-case-d clears progress
  s = applySoftwareAction(s, { type: 'practice-os-shortcut', track: 'ios' });
  s = applySoftwareAction(s, { type: 'practice-os-uninstall', track: 'ios' });
  assert.equal(countCompletedOsTracks(s.caseD), 3);

  s = applySoftwareAction(s, { type: 'reset-case-d' });
  assert.equal(countCompletedOsTracks(s.caseD), 0);
  assert.equal(getSoftwareCourseCompletion(s).caseDComplete, false);
});

test('Case E: dark/light toggle + contrast readability verification', () => {
  let s = createInitialSoftwareCourseState();
  s = applySoftwareAction(s, { type: 'select-case', caseId: 'case-e' });
  assert.equal(s.activeCase, 'case-e');
  assert.equal(s.caseE.simTheme, 'light');
  assert.equal(getSoftwareCourseCompletion(s).caseEComplete, false);

  // Selecting low-contrast emits error and never completes
  s = applySoftwareAction(s, { type: 'verify-contrast-readability', choice: 'low-contrast' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseE.contrastVerified, false);
  assert.equal(getSoftwareCourseCompletion(s).caseEComplete, false);

  // High-contrast alone without toggling theme is not yet complete
  s = applySoftwareAction(s, { type: 'verify-contrast-readability', choice: 'high-contrast' });
  assert.equal(s.feedback.kind, 'ok');
  assert.equal(s.caseE.contrastVerified, true);
  assert.equal(getSoftwareCourseCompletion(s).caseEComplete, false);

  // Toggle theme completes Case E
  s = applySoftwareAction(s, { type: 'toggle-sim-theme' });
  assert.equal(s.caseE.simTheme, 'dark');
  assert.equal(s.caseE.hasToggledTheme, true);
  assert.equal(getSoftwareCourseCompletion(s).caseEComplete, true);

  // Reset Case E
  s = applySoftwareAction(s, { type: 'reset-case-e' });
  assert.equal(s.caseE.simTheme, 'light');
  assert.equal(s.caseE.hasToggledTheme, false);
  assert.equal(s.caseE.contrastVerified, false);
  assert.equal(getSoftwareCourseCompletion(s).caseEComplete, false);
});

test('Case F & full 6-case progression: inspect channels, reject traps, verify official channel, and reach 6/6', () => {
  let s = createInitialSoftwareCourseState();
  assert.equal(SOFTWARE_DOWNLOAD_CHANNELS.length, 4);

  // Case F traps rejected
  s = applySoftwareAction(s, { type: 'select-case', caseId: 'case-f' });
  s = applySoftwareAction(s, { type: 'inspect-download-channel', channelId: 'fake-highspeed-downloader' });
  assert.equal(s.caseF.inspectedIds.includes('fake-highspeed-downloader'), true);

  s = applySoftwareAction(s, { type: 'select-official-channel', channelId: 'fake-highspeed-downloader' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseF.verifiedOfficial, false);
  assert.equal(getSoftwareCourseCompletion(s).caseFComplete, false);

  s = applySoftwareAction(s, { type: 'select-official-channel', channelId: 'crack-bundle' });
  assert.equal(s.feedback.kind, 'error');
  assert.equal(s.caseF.verifiedOfficial, false);

  // Official channel completes Case F
  s = applySoftwareAction(s, { type: 'select-official-channel', channelId: 'official-site' });
  assert.equal(s.feedback.kind, 'ok');
  assert.equal(s.caseF.verifiedOfficial, true);
  assert.equal(getSoftwareCourseCompletion(s).caseFComplete, true);
  assert.equal(getSoftwareCourseCompletion(s).completedCount, 1);

  // Now complete Cases A..E sequentially and verify completedCount progresses 1 -> 6
  s = applySoftwareAction(s, { type: 'pick-shortcut' });
  s = applySoftwareAction(s, { type: 'move-shortcut-to-bin' });
  s = applySoftwareAction(s, { type: 'request-uninstall' });
  s = applySoftwareAction(s, { type: 'confirm-uninstall' });
  assert.equal(getSoftwareCourseCompletion(s).completedCount, 2);

  s = applySoftwareAction(s, { type: 'press-power' });
  s = applySoftwareAction(s, { type: 'open-advanced-options' });
  s = applySoftwareAction(s, { type: 'run-startup-repair' });
  s = applySoftwareAction(s, { type: 'unplug-usb' });
  s = applySoftwareAction(s, { type: 'restart-pc' });
  s = applySoftwareAction(s, { type: 'select-normal-boot' });
  assert.equal(getSoftwareCourseCompletion(s).completedCount, 3);

  s = applySoftwareAction(s, { type: 'open-save-dialog' });
  s = applySoftwareAction(s, { type: 'confirm-save' });
  s = applySoftwareAction(s, { type: 'edit-doc', content: '再次修改' });
  assert.equal(getSoftwareCourseCompletion(s).completedCount, 4);

  s = applySoftwareAction(s, { type: 'practice-os-shortcut', track: 'windows' });
  s = applySoftwareAction(s, { type: 'practice-os-uninstall', track: 'windows' });
  s = applySoftwareAction(s, { type: 'practice-os-shortcut', track: 'ios' });
  s = applySoftwareAction(s, { type: 'practice-os-uninstall', track: 'ios' });
  assert.equal(getSoftwareCourseCompletion(s).completedCount, 5);

  s = applySoftwareAction(s, { type: 'toggle-sim-theme' });
  s = applySoftwareAction(s, { type: 'verify-contrast-readability', choice: 'high-contrast' });

  const done = getSoftwareCourseCompletion(s);
  assert.equal(done.totalCases, 6);
  assert.equal(done.completedCount, 6);
  assert.equal(done.allComplete, true);

  s = applySoftwareAction(s, { type: 'reset-all' });
  assert.equal(getSoftwareCourseCompletion(s).completedCount, 0);
  assert.equal(getSoftwareCourseCompletion(s).allComplete, false);
});

test('Case B history caps at <= 20 entries under repeated open-advanced-options / run-startup-repair cycles', () => {
  let s = createInitialSoftwareCourseState();
  s = applySoftwareAction(s, { type: 'select-case', caseId: 'case-b' });
  s = applySoftwareAction(s, { type: 'press-power' });
  assert.equal(s.caseB.history.length, 1);

  for (let i = 0; i < 25; i += 1) {
    s = applySoftwareAction(s, { type: 'open-advanced-options' });
    s = applySoftwareAction(s, { type: 'run-startup-repair' });
  }
  assert.ok(
    s.caseB.history.length <= 20,
    `Expected caseB.history.length <= 20, got ${s.caseB.history.length}`
  );
  assert.equal(s.caseB.history.length, 20);
});
