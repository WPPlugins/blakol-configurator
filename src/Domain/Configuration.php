<?php
/**
 * Domain entity for a customer's filled-in FORM.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Domain;
use DateTimeImmutable;
use DateTimeZone;
defined( 'ABSPATH' ) || exit;
final class Configuration {
	public const STATUS_DRAFT     = 'draft';
	public const STATUS_IN_CART   = 'in_cart';
	public const STATUS_ORDERED   = 'ordered';
	public const STATUS_ABANDONED = 'abandoned';
	private ?int $id;
	private string $uuid;
	private int $form_id;
	private int $product_id;
	private ?int $user_id;
	private ?string $cart_item_key;
	private ?int $order_item_id;
	private array $values_data;
	private ?float $calculated_price;
	private array $price_breakdown;
	private string $status;
	private DateTimeImmutable $created_at;
	private DateTimeImmutable $updated_at;
	public function __construct(
		?int $id,
		string $uuid,
		int $form_id,
		int $product_id,
		?int $user_id,
		?string $cart_item_key,
		?int $order_item_id,
		array $values_data,
		?float $calculated_price,
		string $status,
		DateTimeImmutable $created_at,
		DateTimeImmutable $updated_at,
		array $price_breakdown = []
	) {
		$this->id               = $id;
		$this->uuid             = $uuid;
		$this->form_id          = $form_id;
		$this->product_id       = $product_id;
		$this->user_id          = $user_id;
		$this->cart_item_key    = $cart_item_key;
		$this->order_item_id    = $order_item_id;
		$this->values_data      = $values_data;
		$this->calculated_price = $calculated_price;
		$this->price_breakdown  = $price_breakdown;
		$this->status           = $status;
		$this->created_at       = $created_at;
		$this->updated_at       = $updated_at;
	}
	public static function create( int $form_id, int $product_id, ?int $user_id = null ): self {
		$now = new DateTimeImmutable( 'now', new DateTimeZone( 'UTC' ) );
		return new self(
			null,
			wp_generate_uuid4(),
			$form_id,
			$product_id,
			$user_id,
			null,
			null,
			[],
			null,
			self::STATUS_DRAFT,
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
	public function form_id(): int {
		return $this->form_id;
	}
	public function product_id(): int {
		return $this->product_id;
	}
	public function user_id(): ?int {
		return $this->user_id;
	}
	public function cart_item_key(): ?string {
		return $this->cart_item_key;
	}
	public function order_item_id(): ?int {
		return $this->order_item_id;
	}
	public function values_data(): array {
		return $this->values_data;
	}
	public function calculated_price(): ?float {
		return $this->calculated_price;
	}
	public function price_breakdown(): array {
		return $this->price_breakdown;
	}
	public function status(): string {
		return $this->status;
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
	public function with_values_data( array $values_data ): self {
		$clone              = clone $this;
		$clone->values_data = $values_data;
		return $clone;
	}
	public function with_calculated_price( ?float $calculated_price ): self {
		$clone                   = clone $this;
		$clone->calculated_price = $calculated_price;
		return $clone;
	}
	public function with_price_breakdown( array $price_breakdown ): self {
		$clone                  = clone $this;
		$clone->price_breakdown = $price_breakdown;
		return $clone;
	}
	public function with_status( string $status ): self {
		$clone         = clone $this;
		$clone->status = $status;
		return $clone;
	}
	public function with_user_id( ?int $user_id ): self {
		$clone          = clone $this;
		$clone->user_id = $user_id;
		return $clone;
	}
	public function with_cart_item_key( ?string $cart_item_key ): self {
		$clone                = clone $this;
		$clone->cart_item_key = $cart_item_key;
		return $clone;
	}
	public function with_order_item_id( ?int $order_item_id ): self {
		$clone                = clone $this;
		$clone->order_item_id = $order_item_id;
		return $clone;
	}
	public function with_updated_at( DateTimeImmutable $updated_at ): self {
		$clone             = clone $this;
		$clone->updated_at = $updated_at;
		return $clone;
	}
}
