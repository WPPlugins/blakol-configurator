<?php
/**
 * Read-only context passed to contextual pricing rules.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Pricing;
defined( 'ABSPATH' ) || exit;
final class PricingContext {
	private array $values;
	private float $base_price;
	private int $quantity;
	private string $user_role;
	private float $currency_rate;
	public function __construct(
		array $values,
		float $base_price,
		int $quantity,
		string $user_role,
		float $currency_rate
	) {
		$this->values        = $values;
		$this->base_price    = $base_price;
		$this->quantity      = max( 1, $quantity );
		$this->user_role     = $user_role;
		$this->currency_rate = $currency_rate > 0 ? $currency_rate : 1.0;
	}
	public function values(): array {
		return $this->values;
	}
	public function value( string $field_key ) {
		return $this->values[ $field_key ] ?? null;
	}
	public function base_price(): float {
		return $this->base_price;
	}
	public function quantity(): int {
		return $this->quantity;
	}
	public function user_role(): string {
		return $this->user_role;
	}
	public function currency_rate(): float {
		return $this->currency_rate;
	}
}
