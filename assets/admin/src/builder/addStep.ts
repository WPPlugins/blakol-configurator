/**
 * What "add a step" does, in both builder views.
 *
 * A FORM without steps keeps its fields in one container that is not a step.
 * Adding the first step to such a FORM turns those fields into step one and
 * adds an empty step two, which matches the storefront, where fields without
 * a step show in the first step. A FORM that already has steps just gets one
 * more empty step. Nothing changes until a step is added.
 */

import { createRoutingEdge, createStepDraft } from './store';
import type { FieldDraft, RoutingEdge, RoutingGraph, StepDraft } from './types';

/** What the builder knows when the author asks for a step. */
export interface AddStepState {
	/** The FORM's steps (not the deleted ones). */
	steps: StepDraft[];
	/** The FORM's fields (not the deleted ones). */
	fields: FieldDraft[];
	/**
	 * The flow graph being edited, or null when the view does not edit one
	 * (Panel view). With null, steps follow each other in order.
	 */
	routing: RoutingGraph | null;
}

/** The store actions adding a step needs. */
export interface AddStepActions {
	addStepLocal: (step: StepDraft) => void;
	updateFieldLocal: (localId: string, patch: Partial<FieldDraft>) => void;
	setEntryLocal: (entry: string | null) => void;
	addEdgeLocal: (edge: RoutingEdge) => void;
}

/** What was created. */
export interface AddedSteps {
	/**
	 * The step made from the FORM's existing fields, when this was the first
	 * step of a FORM with fields; otherwise null.
	 */
	adopted: StepDraft | null;
	/** The new, empty step the author asked for. */
	added: StepDraft;
}

/**
 * Add a step to the FORM being edited.
 *
 * @param state    The FORM as the view sees it now.
 * @param actions  The store actions.
 * @param stepName Names step number N ("Step 1", "Step 2" …).
 * @return The step(s) created.
 */
export function addStepToForm(
	state: AddStepState,
	actions: AddStepActions,
	stepName: (n: number) => string
): AddedSteps {
	const { steps, fields, routing } = state;

	// A FORM without steps but with fields: those fields become step one.
	// With no steps every field counts as outside a step, whatever its
	// leftover `stepId`.
	if (steps.length === 0 && fields.length > 0) {
		const first = createStepDraft(stepName(1));
		const second = createStepDraft(stepName(2));
		actions.addStepLocal(first);
		// Section children too, as each has its own `stepId`.
		fields.forEach((field) => {
			actions.updateFieldLocal(field.localId, { stepId: first.localId });
		});
		actions.addStepLocal(second);

		if (routing) {
			// Start at step one and connect it to step two. Later steps
			// start unconnected, but without this arrow the new step would
			// not be part of the FORM.
			actions.setEntryLocal(first.key);
			actions.addEdgeLocal(createRoutingEdge(first.key, second.key));
		}
		return { adopted: first, added: second };
	}

	const added = createStepDraft(stepName(steps.length + 1));
	actions.addStepLocal(added);
	// The first step of an empty FORM becomes the entry. Its graph starts
	// empty, and a graph without an entry draws no arrows at all. (The
	// storefront falls back to step order either way.)
	if (routing && null === routing.entry && 0 === steps.length) {
		actions.setEntryLocal(added.key);
	}
	return { adopted: null, added };
}
