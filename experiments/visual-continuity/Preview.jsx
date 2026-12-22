import React from 'react';
import { VisualContinuityPreview as ForestPreview } from '../../components/visual-continuity/ForestPreview.jsx';
import { TEST_SCRIPT } from './planner.js';

export function VisualContinuityPreview(props = {}) {
  return <ForestPreview {...props} initialState={props.initialState ?? {
    script: TEST_SCRIPT, extractedScript: null, characters: [], beats: [], provider: null, selected: 0, preset: 'front', shotSettings: {}
  }} />;
}
