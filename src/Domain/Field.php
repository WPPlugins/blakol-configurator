<?php
/**
 * Domain entity for a field belonging to a FORM.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Domain;
defined( 'ABSPATH' ) || exit;
final class Field {
	private ?int $id;
	private int $form_id;
	private ?int $parent_field_id;
	private ?int $step_id;
	private string $field_key;
	private string $field_type;
	private ?string $label;
	private ?string $placeholder;
	private ?string $help_text;
	private bool $is_required;
	private int $sort_order;
	private array $config;
	private ?array $pricing;
	private ?array $conditions;
	public function __construct(
		?int $id,
		int $form_id,
		?int $parent_field_id,
		?int $step_id,
		string $field_key,
		string $field_type,
		?string $label,
		?string $placeholder,
		?string $help_text,
		bool $is_required,
		int $sort_order,
		array $config,
		?array $pricing,
		?array $conditions
	) {
		$this->id              = $id;
		$this->form_id         = $form_id;
		$this->parent_field_id = $parent_field_id;
		$this->step_id         = $step_id;
		$this->field_key       = $field_key;
		$this->field_type      = $field_type;
		$this->label           = $label;
		$this->placeholder     = $placeholder;
		$this->help_text       = $help_text;
		$this->is_required     = $is_required;
		$this->sort_order      = $sort_order;
		$this->config          = $config;
		$this->pricing         = $pricing;
		$this->conditions      = $conditions;
	}
	public static function create( int $form_id, string $field_key, string $field_type ): self {
		return new self(
			null,
			$form_id,
			null,
			null,
			$field_key,
			$field_type,
			null,
			null,
			null,
			false,
			0,
			[],
			null,
			null
		);
	}
	public function id(): ?int {
		return $this->id;
	}
	public function form_id(): int {
		return $this->form_id;
	}
	public function parent_field_id(): ?int {
		return $this->parent_field_id;
	}
	public function step_id(): ?int {
		return $this->step_id;
	}
	public function field_key(): string {
		return $this->field_key;
	}
	public function field_type(): string {
		return $this->field_type;
	}
	public function label(): ?string {
		return $this->label;
	}
	public function placeholder(): ?string {
		return $this->placeholder;
	}
	public function help_text(): ?string {
		return $this->help_text;
	}
	private const NEVER_REQUIRED_TYPES = [ 'html', 'separator' ];
	public function is_required(): bool {
		$never = (array) apply_filters( 'blakol_cfw_never_required_types', self::NEVER_REQUIRED_TYPES );
		if ( in_array( $this->field_type, $never, true ) ) {
			return false;
		}
		return $this->is_required;
	}
	public function sort_order(): int {
		return $this->sort_order;
	}
	public function config(): array {
		return $this->config;
	}
	public function pricing(): ?array {
		return PricingShape::upgrade( $this->pricing, $this->field_type );
	}
	public function conditions(): ?array {
		return $this->conditions;
	}
	public function show_in_order(): bool {
		if ( ! array_key_exists( 'show_in_order', $this->config ) ) {
			return true;
		}
		return (bool) $this->config['show_in_order'];
	}
	public function show_in_cart(): bool {
		if ( ! array_key_exists( 'show_in_cart', $this->config ) ) {
			return true;
		}
		return (bool) $this->config['show_in_cart'];
	}
	public function show_label(): bool {
		if ( ! array_key_exists( 'show_label', $this->config ) ) {
			return true;
		}
		return (bool) $this->config['show_label'];
	}
	public function with_id( int $id ): self {
		$clone     = clone $this;
		$clone->id = $id;
		return $clone;
	}
	public function with_parent_field_id( ?int $parent_field_id ): self {
		$clone                  = clone $this;
		$clone->parent_field_id = $parent_field_id;
		return $clone;
	}
	public function with_step_id( ?int $step_id ): self {
		$clone          = clone $this;
		$clone->step_id = $step_id;
		return $clone;
	}
	public function with_field_key( string $field_key ): self {
		$clone            = clone $this;
		$clone->field_key = $field_key;
		return $clone;
	}
	public function with_field_type( string $field_type ): self {
		$clone             = clone $this;
		$clone->field_type = $field_type;
		return $clone;
	}
	public function with_label( ?string $label ): self {
		$clone        = clone $this;
		$clone->label = $label;
		return $clone;
	}
	public function with_placeholder( ?string $placeholder ): self {
		$clone              = clone $this;
		$clone->placeholder = $placeholder;
		return $clone;
	}
	public function with_help_text( ?string $help_text ): self {
		$clone            = clone $this;
		$clone->help_text = $help_text;
		return $clone;
	}
	public function with_is_required( bool $is_required ): self {
		$clone              = clone $this;
		$clone->is_required = $is_required;
		return $clone;
	}
	public function with_sort_order( int $sort_order ): self {
		$clone             = clone $this;
		$clone->sort_order = $sort_order;
		return $clone;
	}
	public function with_config( array $config ): self {
		$clone         = clone $this;
		$clone->config = $config;
		return $clone;
	}
	public function with_pricing( ?array $pricing ): self {
		$clone          = clone $this;
		$clone->pricing = $pricing;
		return $clone;
	}
	public function with_conditions( ?array $conditions ): self {
		$clone             = clone $this;
		$clone->conditions = $conditions;
		return $clone;
	}
}
