<?php
/**
 * Domain entity for a step in a multistep FORM.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Domain;
defined( 'ABSPATH' ) || exit;
final class Step {
	private ?int $id;
	private int $form_id;
	private string $step_key;
	private ?string $title;
	private ?string $description;
	private ?string $nav_label;
	private int $sort_order;
	private ?array $branching_rules;
	public function __construct(
		?int $id,
		int $form_id,
		string $step_key,
		?string $title,
		?string $description,
		?string $nav_label,
		int $sort_order,
		?array $branching_rules
	) {
		$this->id              = $id;
		$this->form_id         = $form_id;
		$this->step_key        = $step_key;
		$this->title           = $title;
		$this->description     = $description;
		$this->nav_label       = $nav_label;
		$this->sort_order      = $sort_order;
		$this->branching_rules = $branching_rules;
	}
	public static function create( int $form_id, string $step_key ): self {
		return new self( null, $form_id, $step_key, null, null, null, 0, null );
	}
	public function id(): ?int {
		return $this->id;
	}
	public function form_id(): int {
		return $this->form_id;
	}
	public function step_key(): string {
		return $this->step_key;
	}
	public function title(): ?string {
		return $this->title;
	}
	public function description(): ?string {
		return $this->description;
	}
	public function nav_label(): ?string {
		return $this->nav_label;
	}
	public function sort_order(): int {
		return $this->sort_order;
	}
	public function branching_rules(): ?array {
		return $this->branching_rules;
	}
	public function with_id( int $id ): self {
		$clone     = clone $this;
		$clone->id = $id;
		return $clone;
	}
	public function with_step_key( string $step_key ): self {
		$clone           = clone $this;
		$clone->step_key = $step_key;
		return $clone;
	}
	public function with_title( ?string $title ): self {
		$clone        = clone $this;
		$clone->title = $title;
		return $clone;
	}
	public function with_description( ?string $description ): self {
		$clone              = clone $this;
		$clone->description = $description;
		return $clone;
	}
	public function with_nav_label( ?string $nav_label ): self {
		$clone            = clone $this;
		$clone->nav_label = $nav_label;
		return $clone;
	}
	public function with_sort_order( int $sort_order ): self {
		$clone             = clone $this;
		$clone->sort_order = $sort_order;
		return $clone;
	}
	public function with_branching_rules( ?array $branching_rules ): self {
		$clone                  = clone $this;
		$clone->branching_rules = $branching_rules;
		return $clone;
	}
}
