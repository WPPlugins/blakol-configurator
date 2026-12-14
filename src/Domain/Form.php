<?php
/**
 * Domain entity for a FORM definition.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Domain;
use DateTimeImmutable;
defined( 'ABSPATH' ) || exit;
final class Form {
	public const STATUS_DRAFT    = 'draft';
	public const STATUS_ACTIVE   = 'active';
	public const STATUS_ARCHIVED = 'archived';
	public const DISPLAY_EMBEDDED = 'embedded';
	public const DISPLAY_MODAL    = 'modal';
	public const DISPLAY_DRAWER   = 'drawer';
	public const DISPLAY_FULLPAGE = 'fullpage';
	public const DISPLAY_MULTISTEP = 'multistep';
	private ?int $id;
	private string $uuid;
	private string $name;
	private string $slug;
	private string $status;
	private string $display_mode;
	private array $settings;
	private int $version;
	private ?int $author_id;
	private DateTimeImmutable $created_at;
	private DateTimeImmutable $updated_at;
	public function __construct(
		?int $id,
		string $uuid,
		string $name,
		string $slug,
		string $status,
		string $display_mode,
		array $settings,
		int $version,
		?int $author_id,
		DateTimeImmutable $created_at,
		DateTimeImmutable $updated_at
	) {
		$this->id           = $id;
		$this->uuid         = $uuid;
		$this->name         = $name;
		$this->slug         = $slug;
		$this->status       = $status;
		$this->display_mode = $display_mode;
		$this->settings     = $settings;
		$this->version      = $version;
		$this->author_id    = $author_id;
		$this->created_at   = $created_at;
		$this->updated_at   = $updated_at;
	}
	public static function create( string $name, string $slug, ?int $author_id = null ): self {
		$now = new DateTimeImmutable( 'now', new \DateTimeZone( 'UTC' ) );
		return new self(
			null,
			wp_generate_uuid4(),
			$name,
			$slug,
			self::STATUS_DRAFT,
			self::DISPLAY_EMBEDDED,
			[],
			1,
			$author_id,
			$now,
			$now
		);
	}
	public function id(): ?int {
		return $this->id;
	}
	public function uuid(): string {
		return $this->uuid;
	}
	public function name(): string {
		return $this->name;
	}
	public function slug(): string {
		return $this->slug;
	}
	public function status(): string {
		return $this->status;
	}
	public function display_mode(): string {
		return $this->display_mode;
	}
	public function settings(): array {
		return $this->settings;
	}
	public function version(): int {
		return $this->version;
	}
	public function author_id(): ?int {
		return $this->author_id;
	}
	public function created_at(): DateTimeImmutable {
		return $this->created_at;
	}
	public function updated_at(): DateTimeImmutable {
		return $this->updated_at;
	}
	public function with_id( int $id ): self {
		$clone     = clone $this;
		$clone->id = $id;
		return $clone;
	}
	public function with_name( string $name ): self {
		$clone       = clone $this;
		$clone->name = $name;
		return $clone;
	}
	public function with_slug( string $slug ): self {
		$clone       = clone $this;
		$clone->slug = $slug;
		return $clone;
	}
	public function with_status( string $status ): self {
		$clone         = clone $this;
		$clone->status = $status;
		return $clone;
	}
	public function with_display_mode( string $display_mode ): self {
		$clone               = clone $this;
		$clone->display_mode = $display_mode;
		return $clone;
	}
	public function with_settings( array $settings ): self {
		$clone           = clone $this;
		$clone->settings = $settings;
		return $clone;
	}
	public function with_bumped_version(): self {
		$clone          = clone $this;
		$clone->version = $this->version + 1;
		return $clone;
	}
	public function with_updated_at( DateTimeImmutable $updated_at ): self {
		$clone             = clone $this;
		$clone->updated_at = $updated_at;
		return $clone;
	}
}
