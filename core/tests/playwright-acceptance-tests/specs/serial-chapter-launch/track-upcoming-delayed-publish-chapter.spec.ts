// Copyright 2026 The Oppia Authors. All Rights Reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//      http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS-IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

/**
 * @fileoverview Acceptance test for tracking and publishing serial chapters.
 * https://docs.google.com/document/d/1mc64U-sHzX4gWzqTrS4stvaysy88HorYzX_vW0zLQy4/edit?tab=t.5otc6j266cak
 *
 * TODO(#26053): Move serial chapter acceptance tests into the existing CUJ
 * structure and integrate them with the redesigned Learner Dashboard flows.
 */

import {test} from '@playwright/test';
import testConstants from '../../utilities/common/test-constants';
import {UserFactory} from '../../utilities/common/user-factory';
import {CurriculumAdmin} from '../../utilities/user/curriculum-admin';
import {ExplorationEditor} from '../../utilities/user/exploration-editor';

const ROLES = testConstants.Roles;
const topicName = 'Place Values';
const skillName = 'Place Values skills';
const storyName = "Jamie's Adventures in the Arcade";
const placeValueChapters = [
  'What are the Place Values',
  'Find the Value of a Number',
  'Comparing Numbers',
  'Rounding Numbers part 1',
];

test.describe('Serial chapter launch', function () {
  let curriculumAdmin: CurriculumAdmin & ExplorationEditor;
  let storyId: string;

  test.beforeAll(async function ({browser}) {
    test.setTimeout(1200000);
    curriculumAdmin = await UserFactory.createNewUser(
      'curriculumAdm',
      'curriculumAdmin@example.com',
      browser,
      [ROLES.CURRICULUM_ADMIN]
    );

    const releaseCoordinator = await UserFactory.createNewUser(
      'releaseAdm',
      'releaseAdm@example.com',
      browser,
      [ROLES.RELEASE_COORDINATOR]
    );
    await releaseCoordinator.enableFeatureFlag(
      'serial_chapter_launch_curriculum_admin_view'
    );
    await releaseCoordinator.enableFeatureFlag(
      'serial_chapter_launch_learner_view'
    );
    await UserFactory.closeBrowserForUser(releaseCoordinator);

    await curriculumAdmin.createNewClassroom('Math', 'math');
    await curriculumAdmin.updateClassroom(
      'Math',
      'Welcome to Math classroom!',
      'This course covers basic operations.',
      'In this course, you will learn the following topics: Place Values.'
    );
    await curriculumAdmin.createAndPublishTopic(
      topicName,
      'Place Values subtopics',
      skillName,
      true
    );
    await curriculumAdmin.createQuestionsForSkill(skillName, 7);
    await curriculumAdmin.addTopicToClassroom('Math', topicName);
    await curriculumAdmin.publishClassroom('Math');

    const explorationIds: string[] = [];
    for (const [index, chapter] of placeValueChapters.entries()) {
      const explorationId =
        await curriculumAdmin.createAndPublishExplorationWithCards(
          chapter,
          'Algebra',
          1,
          index === 0
        );
      explorationIds.push(explorationId);
    }

    storyId = await curriculumAdmin.addStoryToTopic(
      storyName,
      'story',
      topicName
    );
    for (const [index, chapter] of placeValueChapters.entries()) {
      await curriculumAdmin.addChapter(chapter, explorationIds[index]);
    }
    await curriculumAdmin.saveStoryDraft();
  });

  test('should track, publish, unpublish, and republish chapters', async function () {
    const [firstChapter, secondChapter, thirdChapter, fourthChapter] =
      placeValueChapters;
    await curriculumAdmin.openChapterEditor(firstChapter);
    await curriculumAdmin.completeChapterPublicationChecklist(skillName);
    await curriculumAdmin.markChapterReadyToPublish();

    await curriculumAdmin.openStoryEditorWithId(storyId);
    await curriculumAdmin.expectChaptersToHaveStatus(
      [firstChapter],
      'Ready To Publish'
    );
    await curriculumAdmin.expectChapterToHavePlannedPublicationDate(
      firstChapter
    );
    await curriculumAdmin.publishChaptersUpTo(1);
    await curriculumAdmin.openStoryEditorWithId(storyId);
    await curriculumAdmin.expectChaptersToHaveStatus(
      [firstChapter],
      'Published'
    );

    await curriculumAdmin.publishChaptersUpTo(0);
    await curriculumAdmin.respondToChapterUnpublishConfirmation(false);
    await curriculumAdmin.expectChaptersToHaveStatus(
      [firstChapter],
      'Published'
    );

    await curriculumAdmin.openStoryEditorWithId(storyId);
    await curriculumAdmin.publishChaptersUpTo(0);
    await curriculumAdmin.respondToChapterUnpublishConfirmation(true);
    await curriculumAdmin.openStoryEditorWithId(storyId);
    await curriculumAdmin.expectChaptersToHaveStatus(
      placeValueChapters,
      'Draft'
    );

    // Unpublishing clears the date but preserves the rest of the checklist.
    await curriculumAdmin.openChapterEditor(firstChapter);
    await curriculumAdmin.setChapterPlannedPublicationDate();
    await curriculumAdmin.markChapterReadyToPublish();
    await curriculumAdmin.openStoryEditorWithId(storyId);
    await curriculumAdmin.expectChaptersToHaveStatus(
      [firstChapter],
      'Ready To Publish'
    );

    // The story editor supports chapter drag and drop only on desktop.
    const canDragChapters = !curriculumAdmin.isViewportAtMobileWidth();
    if (canDragChapters) {
      await curriculumAdmin.publishChaptersUpTo(1);
      await curriculumAdmin.openStoryEditorWithId(storyId);
      await curriculumAdmin.expectChaptersToHaveStatus(
        [firstChapter],
        'Published'
      );
      await curriculumAdmin.dragChapterToChapter(secondChapter, firstChapter);
      await curriculumAdmin.expectTextContentToBe(
        '.e2e-test-published-chapters-drop-error',
        'The positions of published chapters cannot be changed.'
      );
      await curriculumAdmin.expectChaptersInOrder(placeValueChapters);
    }

    for (const chapter of [secondChapter, thirdChapter, fourthChapter]) {
      await curriculumAdmin.openChapterEditor(chapter);
      await curriculumAdmin.completeChapterPublicationChecklist(skillName);
      await curriculumAdmin.markChapterReadyToPublish();
      await curriculumAdmin.openStoryEditorWithId(storyId);
      if (canDragChapters && chapter === secondChapter) {
        await curriculumAdmin.dragChapterToChapter(secondChapter, thirdChapter);
        await curriculumAdmin.expectChaptersInOrder([
          firstChapter,
          thirdChapter,
          secondChapter,
          fourthChapter,
        ]);
        await curriculumAdmin.saveStoryDraft();
      }
    }

    await curriculumAdmin.publishChaptersUpTo(placeValueChapters.length);
    await curriculumAdmin.openStoryEditorWithId(storyId);
    await curriculumAdmin.expectChaptersToHaveStatus(
      placeValueChapters,
      'Published'
    );
  });

  test.afterAll(async function () {
    await UserFactory.closeAllBrowsers();
  });
});
