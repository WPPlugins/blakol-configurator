<?php
/**
 * Domain entity for a FORM-to-product assignment.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Domain;
defined( 'ABSPATH' ) || exit;
final class Assignment {
	public const OBJECT_PRODUCT  = 'product';
	public const OBJECT_CATEGORY = 'category';
	public const OBJECT_TAG      = 'tag';
	public const OBJECT_ALL      = 'all';
	private ?int $id;
	private int $form_id;
	private string $object_type;
	private ?int $object_id;
	private int $priority;
	private bool $is_enabled;
	public function __construct(
		?int $id,
		int $form_id,
		string $object_type,
		?int $object_id,
		int $priority,
		bool $is_enabled
	) {
		$this->id          = $id;
		$this->form_id     = $form_id;
		$this->object_type = $object_type;
		$this->object_id   = $object_id;
		$this->priority    = $priority;
		$this->is_enabled  = $is_enabled;
	}
	public static function create(
		int $form_id,
		string $object_type,
		?int $object_id,
		int $priority = 10
	): self {
		return new self( null, $form_id, $object_type, $object_id, $priority, true );
	}
	public function id(): ?int {
		return $this->id;
	}
	public function form_id(): int {
		return $this->form_id;
	}
	public function object_type(): string {
		return $this->object_type;
	}
	public function object_id(): ?int {
		return $this->object_id;
	}
	public function priority(): int {
		return $this->priority;
	}
	public function is_enabled(): bool {
		return $this->is_enabled;
	}
	public function with_id( int $id ): self {
		$clone     = clone $this;
		$clone->id = $id;
		return $clone;
	}
	public function with_priority( int $priority ): self {
		$clone           = clone $this;
		$clone->priority = $priority;
		return $clone;
	}
	public function with_is_enabled( bool $is_enabled ): self {
		$clone             = clone $this;
		$clone->is_enabled = $is_enabled;
		return $clone;
	}
}
