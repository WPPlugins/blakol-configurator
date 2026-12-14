/**
 * The step controller of a multi-step FORM, with no DOM of its own.
 *
 * It holds the ordered steps, which fields belong to each step, the current
 * step, Next / Back navigation, per-step validation and the step events.
 * `Modes/Multistep.js` is its view.
 *
 * Steps follow their order unless another bundle sets a step flow
 * ({@link setStepFlow}) that applies to the wizard; then the flow picks the
 * first and the next step and which fields are on the path.
 *
 * The current step is not saved, so a reload restarts the wizard.
 *
 * Events:
 *   - `blakol-cfw:step:enter`    `{ formId, stepIndex, stepKey }`
 *   - `blakol-cfw:step:leave`    `{ formId, stepIndex, stepKey, valid }`
 *   - `blakol-cfw:step:complete` `{ formId, stepIndex, values }`
 */

import { Events, dispatch } from './EventBus';
import { contextFor } from './bootContext';

/**
 * `(controller, stepKeys) => flow|null`, set by {@link setStepFlow}.
 *
 * @type {Function|null}
 */
let stepFlowFactory = null;

/**
 * Let another bundle decide a wizard's step order. The factory runs once
 * per wizard, after its steps and fields are known, and returns null to
 * keep the steps in order, or a flow with:
 *
 *   - `startIndex()`: the first step;
 *   - `nextIndex(current)`: the step after `current` (the step count means
 *     the wizard is complete);
 *   - `inactiveFieldKeys()`: fields the path does not visit;
 *   - `edgePath(values)`: the path for these values, as step indices;
 *   - optional `attachView(view)` / `detachView(view)` for the wizard view.
 *
 * The flow may carry more for its own bundle; the controller keeps it as
 * `flow`.
 *
 * @param {Function|null} factory `(controller, stepKeys) => flow|null`.
 */
export function setStepFlow(factory) {
	stepFlowFactory = typeof factory === 'function' ? factory : null;
}

/**
 * Order steps by `sortOrder`, then `id`. The server already sorts them;
 * this covers payloads built by hand, such as the preview and tests.
 *
 * @param {Array<Object>} steps Raw compiled step payloads.
 * @return {Array<Object>} A new, sorted array.
 */
function orderSteps(steps) {
	return steps.slice().sort((a, b) => {
		const sa = Number(a && a.sortOrder) || 0;
		const sb = Number(b && b.sortOrder) || 0;
		if (sa !== sb) {
			return sa - sb;
		}
		return (Number(a && a.id) || 0) - (Number(b && b.id) || 0);
	});
}

/**
 * One controller per Form: construct it, mount it, then call goNext / goBack.
 */
export class Multistep {
	/**
	 * @param {import('./Form').Form} form               Owning Form controller.
	 * @param {Object}                [options]          Optional controller options.
	 * @param {Array<string>}         [options.stepKeys] Limit the wizard to these step keys, in the
	 *                                                   given order.
	 *                                                   Without it every step is used.
	 */
	constructor(form, options = {}) {
		this.form = form;
		this.mounted = false;

		const rawSteps =
			form && Array.isArray(form.payload && form.payload.steps)
				? form.payload.steps
				: [];

		/** @type {Array<Object>} Ordered step payloads. */
		this.steps = orderSteps(rawSteps);

		// Keep only the requested step keys, in the given order: the limited
		// wizard moves through them in a straight line (`routingActive` stays false). Unknown keys are
		// skipped and duplicates count once.
		const stepKeys =
			options && Array.isArray(options.stepKeys)
				? options.stepKeys
				: null;
		if (stepKeys !== null) {
			const byKey = new Map(
				this.steps.map((s) => [String(s && s.key), s])
			);
			const picked = [];
			const seen = new Set();
			stepKeys.forEach((k) => {
				const key = String(k);
				if (!seen.has(key) && byKey.has(key)) {
					seen.add(key);
					picked.push(byKey.get(key));
				}
			});
			this.steps = picked;
		}

		/** @type {number} Active step (0-based). */
		this.currentStepIndex = 0;

		/**
		 * Each step's fields, in the FORM's field order. A field whose
		 * `stepId` matches no step (or is null, before fields are assigned
		 * to steps) goes to the first step, so its value is not lost.
		 *
		 * @type {Array<Array<Object>>}
		 */
		this.fieldsByStepIndex = this.steps.map(() => []);

		const indexByStepId = new Map();
		this.steps.forEach((step, index) => {
			indexByStepId.set(Number(step && step.id) || 0, index);
		});

		const formFields = Array.isArray(form && form.fields)
			? form.fields
			: [];
		formFields.forEach((field) => {
			if (!field || typeof field.key !== 'string') {
				return;
			}
			if (this.steps.length === 0) {
				return;
			}
			const stepId = Number(field.stepId) || 0;
			if (!indexByStepId.has(stepId)) {
				// In a wizard limited to a branch, such a field belongs to
				// another branch or the page's entry step, so it is left out.
				// Otherwise it is unassigned and goes to the first step.
				if (stepKeys !== null) {
					return;
				}
				this.fieldsByStepIndex[0].push(field);
				return;
			}
			this.fieldsByStepIndex[indexByStepId.get(stepId)].push(field);
		});

		// The server-set context, copied per controller. Read through
		// `contextFor`, never from `window.blakolCfwBoot`, which exists only
		// on the product page.
		this.context = contextFor(form);

		/**
		 * The wizard's step flow, when another bundle set one
		 * ({@link setStepFlow}) and it applies to this wizard; null: the
		 * steps follow their order.
		 *
		 * @type {Object|null}
		 */
		this.flow = stepFlowFactory
			? stepFlowFactory(this, stepKeys) || null
			: null;
		/** @type {boolean} A step flow decides the order. */
		this.routingActive = this.flow !== null;

		// With a flow the wizard starts where the flow says.
		if (this.flow) {
			this.currentStepIndex = this.flow.startIndex();
		}

		/**
		 * The step indices visited, in order, so Back returns to the step
		 * shown before rather than to index − 1, which branching breaks.
		 *
		 * @type {Array<number>}
		 */
		this.visitedPath = this.steps.length > 0 ? [this.currentStepIndex] : [];

		/**
		 * Every step shown since the wizard opened or was last reset. Going
		 * back shortens `visitedPath`, but this set keeps the later steps,
		 * so the shopper can return to where they had got to.
		 *
		 * @type {Set<number>}
		 */
		this.reachedSteps = new Set(this.visitedPath);

		// Restored values may already route past a branch. The view keeps
		// this current on every value change.
		this.refreshGraphInactiveFields();
	}

	/**
	 * Index of the step with the given key, or -1.
	 *
	 * @param {string} key Target step key.
	 * @return {number} Index, or -1.
	 */
	indexOfKey(key) {
		if (!key) {
			return -1;
		}
		for (let i = 0; i < this.steps.length; i++) {
			if (this.steps[i] && this.steps[i].key === key) {
				return i;
			}
		}
		return -1;
	}

	/**
	 * The step after `current`, as an index in `[0, count]`; `count` means
	 * the wizard is complete.
	 *
	 * With a step flow the flow decides. Otherwise it is `current + 1`,
	 * which is also how the server treats a FORM without a graph.
	 *
	 * @param {number} current Current step index.
	 * @return {number} Next step index.
	 */
	branchingNextIndex(current) {
		const count = this.steps.length;
		if (count === 0) {
			return 0;
		}
		if (this.flow) {
			return this.flow.nextIndex(current);
		}
		return current + 1;
	}

	/**
	 * The shopper's path through the steps: the visited history, ending at
	 * the current step, then where the current answers lead from here.
	 * Skipped steps and branches not taken are left out; without a flow
	 * graph it is every step in order.
	 *
	 * The step counter, the step list and the numbering of untitled steps
	 * all use it. It starts from the history rather than a fresh walk from
	 * the entry, so the current step is always on it and a hidden entry step
	 * is not counted.
	 *
	 * @return {Array<number>} Step indices in visit order.
	 */
	navPath() {
		const path = this.visitedPath.slice();
		for (
			let next = this.branchingNextIndex(this.currentStepIndex);
			next < this.steps.length && path.indexOf(next) === -1;
			next = this.branchingNextIndex(next)
		) {
			path.push(next);
		}
		return path;
	}

	/**
	 * The step flow's path for these values, as step indices; empty without
	 * a flow.
	 *
	 * @param {Record<string, unknown>} values Current values.
	 * @return {Array<number>} Step indices in visit order.
	 */
	edgePath(values) {
		return this.flow ? this.flow.edgePath(values) : [];
	}

	/**
	 * Keys of fields on steps the step flow's path does not visit.
	 *
	 * A required field in a branch not taken was never shown, so it must not
	 * block `Form.validate()`.
	 *
	 * @return {Set<string>} Inactive field keys (empty without a flow).
	 */
	graphInactiveFieldKeys() {
		return this.flow ? this.flow.inactiveFieldKeys() : new Set();
	}

	/**
	 * Replace the Form's inactive-field set with the current one. Call on
	 * construction and after every value change.
	 *
	 * Only a wizard with a step flow sets it. A wizard limited to one branch
	 * (`stepKeys`) has none, so it never overwrites the set its owner keeps.
	 *
	 * @return {void}
	 */
	refreshGraphInactiveFields() {
		if (!this.flow) {
			return;
		}
		this.form.setInactiveBranchFieldKeys(this.graphInactiveFieldKeys());
	}

	/**
	 * The first step: where the step flow starts, or the first step.
	 *
	 * @return {number} Initial step index.
	 */
	resolveStartIndex() {
		return this.flow ? this.flow.startIndex() : 0;
	}

	/**
	 * Progress along `navPath()`: `total` is its length and `position` is
	 * the current step's one-based place on it.
	 *
	 * @return {{ position: number, total: number }} Progress.
	 */
	progressInfo() {
		return {
			position: this.visitedPath.length,
			total: this.navPath().length,
		};
	}

	/**
	 * Emit the first `step:enter`. Runs once, and does nothing for a FORM
	 * without steps, which the view renders flat.
	 */
	mount() {
		if (this.mounted) {
			return;
		}
		this.mounted = true;

		if (this.steps.length > 0) {
			this.emitEnter(this.currentStepIndex);
		}
	}

	/**
	 * Number of steps.
	 *
	 * @return {number} Step count.
	 */
	stepCount() {
		return this.steps.length;
	}

	/**
	 * The step payload at an index, or `null` when out of range.
	 *
	 * @param {number} index Step index.
	 * @return {Object|null} Step payload or null.
	 */
	stepAt(index) {
		return this.steps[index] || null;
	}

	/**
	 * The currently active step payload, or `null` when there are none.
	 *
	 * @return {Object|null} Current step payload.
	 */
	currentStep() {
		return this.stepAt(this.currentStepIndex);
	}

	/**
	 * The fields assigned to a step index (FORM field order).
	 *
	 * @param {number} index Step index.
	 * @return {Array<Object>} Field payloads (possibly empty).
	 */
	fieldsForStepIndex(index) {
		return this.fieldsByStepIndex[index] || [];
	}

	/**
	 * Whether Back has nowhere to go, because this is the first step shown.
	 *
	 * Read from the visited history, which `goBack()` follows, not from the
	 * step index: with a graph the entry need not be step 0.
	 *
	 * @return {boolean} `true` when Back has nothing to return to.
	 */
	isFirstStep() {
		return this.visitedPath.length <= 1;
	}

	/**
	 * Whether the current step is the last one the shopper will see, taking
	 * branching into account. Next then completes the wizard.
	 *
	 * @return {boolean} `true` on the final reachable step (and when there are none).
	 */
	isLastStep() {
		if (this.steps.length === 0) {
			return true;
		}
		return (
			this.branchingNextIndex(this.currentStepIndex) >= this.steps.length
		);
	}

	/**
	 * Validate one step's fields through `Form.validateField()`, so Next
	 * applies the same rules as Add to cart, including the skips for hidden
	 * and inactive fields.
	 *
	 * @param {number} index Step index to validate.
	 * @return {Array<{ fieldKey: string, message: string }>} Empty when the step is valid.
	 */
	validateStepAt(index) {
		const errors = [];
		this.fieldsForStepIndex(index).forEach((field) => {
			errors.push(...this.form.validateField(field));
		});
		return errors;
	}

	/**
	 * Advance one step after validating the current one.
	 *
	 * On failure it dispatches `blakol-cfw:form:error` (shaped like
	 * `Form.submit()`'s) and stays. On the last step it dispatches
	 * `blakol-cfw:step:complete` and returns true, so the view can submit the
	 * cart form.
	 *
	 * @return {boolean} `true` when the step advanced or the wizard completed; `false` when blocked / no steps.
	 */
	goNext() {
		if (this.steps.length === 0) {
			return false;
		}

		const from = this.currentStepIndex;
		const errors = this.validateStepAt(from);
		if (errors.length > 0) {
			dispatch(Events.FORM_ERROR, {
				formId: this.form.formId,
				errors,
			});
			return false;
		}

		// An index past the last step means the wizard is complete.
		const next = this.branchingNextIndex(from);
		if (next >= this.steps.length) {
			dispatch(Events.STEP_COMPLETE, {
				formId: this.form.formId,
				stepIndex: from,
				values: this.form.getValues(),
			});
			return true;
		}

		this.emitLeave(from, true);
		this.currentStepIndex = next;
		this.visitedPath.push(next);
		this.emitEnter(next);
		return true;
	}

	/**
	 * Go back to the step shown before, without validating. It follows the
	 * visited history, since index − 1 could be a skipped step.
	 *
	 * @return {boolean} `true` when it moved back; `false` on the first step.
	 */
	goBack() {
		if (this.visitedPath.length <= 1) {
			return false;
		}

		const from = this.currentStepIndex;
		this.visitedPath.pop();
		const target = this.visitedPath[this.visitedPath.length - 1];
		this.emitLeave(from, true);
		this.currentStepIndex = target;
		this.emitEnter(target);
		return true;
	}

	/**
	 * Whether a step tab or accordion header can take the shopper to `index`.
	 *
	 * Reachable: the current step, a step already on their path, the step
	 * Next would open, or a later step they had reached before, when the flow
	 * still leads there through steps they have seen. Other later steps stay
	 * out of reach until the steps in between are filled in.
	 *
	 * @param {number} index Step index.
	 * @return {boolean} Whether a click on it goes there.
	 */
	canReachStep(index) {
		if (
			index === this.currentStepIndex ||
			this.visitedPath.indexOf(index) !== -1 ||
			this.branchingNextIndex(this.currentStepIndex) === index
		) {
			return true;
		}
		if (!this.reachedSteps.has(index)) {
			return false;
		}
		const route = this.forwardRoute(index);
		return (
			route !== null && route.every((step) => this.reachedSteps.has(step))
		);
	}

	/**
	 * The steps the flow goes through from the current one to `index` on the
	 * current answers, `index` last and the current step left out.
	 *
	 * @param {number} index Target step index.
	 * @return {Array<number>|null} The steps, or null when the flow does not lead there.
	 */
	forwardRoute(index) {
		const route = [];
		for (
			let next = this.branchingNextIndex(this.currentStepIndex);
			next < this.steps.length &&
			next !== this.currentStepIndex &&
			route.indexOf(next) === -1;
			next = this.branchingNextIndex(next)
		) {
			route.push(next);
			if (next === index) {
				return route;
			}
		}
		return null;
	}

	/**
	 * Go forward along `route` to a step already reached.
	 *
	 * Each step passed must be valid, as if Next were pressed on it; the
	 * first invalid one stops the jump there and reports the errors. The
	 * target itself is not checked, just as Next does not check the step it
	 * opens.
	 *
	 * @param {Array<number>} route Steps ahead, from `forwardRoute()`.
	 * @return {boolean} `true` when the position changed.
	 */
	jumpForward(route) {
		const from = this.currentStepIndex;
		let landing = route[route.length - 1];
		let errors = [];
		const passed = [from, ...route.slice(0, -1)];
		for (let i = 0; i < passed.length && errors.length === 0; i++) {
			errors = this.validateStepAt(passed[i]);
			if (errors.length > 0) {
				landing = passed[i];
			}
		}

		if (landing !== from) {
			this.emitLeave(from, true);
			this.visitedPath.push(
				...route.slice(0, route.indexOf(landing) + 1)
			);
			this.currentStepIndex = landing;
			this.emitEnter(landing);
		}
		// After the step is shown, so the notice can scroll to the field.
		if (errors.length > 0) {
			dispatch(Events.FORM_ERROR, {
				formId: this.form.formId,
				errors,
			});
		}
		return landing !== from;
	}

	/**
	 * Navigate from a tab or accordion header.
	 *
	 * A visited step is jumped back to, shortening the history like repeated
	 * Back. A later step reached before is jumped forward to
	 * ({@see jumpForward}). Any other forward click acts as `goNext()`, so no
	 * step is skipped without validation.
	 *
	 * @param {number} index Target step index.
	 * @return {boolean} `true` when the position changed.
	 */
	goToStep(index) {
		if (
			this.steps.length === 0 ||
			index === this.currentStepIndex ||
			index < 0 ||
			index >= this.steps.length
		) {
			return false;
		}

		const visitedAt = this.visitedPath.lastIndexOf(index);
		if (visitedAt !== -1) {
			const from = this.currentStepIndex;
			this.visitedPath = this.visitedPath.slice(0, visitedAt + 1);
			this.emitLeave(from, true);
			this.currentStepIndex = index;
			this.emitEnter(index);
			return true;
		}
		const route = this.forwardRoute(index);
		if (route !== null && route.length > 1 && this.canReachStep(index)) {
			return this.jumpForward(route);
		}
		return this.goNext();
	}

	/**
	 * Apply a `blakol-cfw:variation:change`: the step flow, when it follows
	 * the variation, re-routes. Without one nothing changes.
	 *
	 * @param {{ variationId?: number, attributes?: Record<string, string> }} detail Event detail.
	 * @return {void}
	 */
	applyVariation(detail) {
		if (this.flow && typeof this.flow.applyVariation === 'function') {
			this.flow.applyVariation(detail);
		}
	}

	/**
	 * Reset every field to its default and forget the steps reached.
	 *
	 * Values go through `Form.setValue`, so `field:change` fires for each,
	 * and the inputs on the page are updated to match.
	 *
	 * @return {void}
	 */
	resetValues() {
		this.reachedSteps = new Set();
		const fields = Array.isArray(this.form && this.form.fields)
			? this.form.fields
			: [];
		const cleared = [];
		fields.forEach((field) => {
			if (!field || typeof field.key !== 'string') {
				return;
			}
			const cfg =
				field.config && typeof field.config === 'object'
					? field.config
					: {};
			const value = 'default' in cfg ? cfg.default : '';
			this.form.setValue(field.key, value);
			cleared.push([field.key, value]);
		});

		// `setValue` does not touch the inputs, so update them too. The
		// helper loads on demand to keep it out of the core bundle.
		const root =
			this.form && this.form.rootElement ? this.form.rootElement : null;
		if (root && cleared.length > 0) {
			import(/* webpackChunkName: "dom-values" */ './domValues').then(
				({ applyValueToDom }) => {
					cleared.forEach(([key, value]) =>
						applyValueToDom(root, key, value)
					);
				}
			);
		}
	}

	/**
	 * Resolve a step's key for an event payload.
	 *
	 * @param {number} index Step index.
	 * @return {string} The step key, or '' when unknown.
	 */
	stepKeyAt(index) {
		const step = this.stepAt(index);
		return step && typeof step.key === 'string' ? step.key : '';
	}

	/**
	 * Dispatch `blakol-cfw:step:enter` for a step index.
	 *
	 * @param {number} index Step being entered.
	 */
	emitEnter(index) {
		this.reachedSteps.add(index);
		dispatch(Events.STEP_ENTER, {
			formId: this.form.formId,
			stepIndex: index,
			stepKey: this.stepKeyAt(index),
		});
	}

	/**
	 * Dispatch `blakol-cfw:step:leave` for a step index.
	 *
	 * @param {number}  index Step being left.
	 * @param {boolean} valid Whether the step passed validation. Always
	 *                        true here: Next leaves only a valid step, and
	 *                        Back does not validate.
	 */
	emitLeave(index, valid) {
		dispatch(Events.STEP_LEAVE, {
			formId: this.form.formId,
			stepIndex: index,
			stepKey: this.stepKeyAt(index),
			valid,
		});
	}
}

export default Multistep;
