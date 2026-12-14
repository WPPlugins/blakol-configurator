<?php
/**
 * A per-unit surcharge multiplied by the cart line quantity.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Pricing\Rule;
defined( 'ABSPATH' ) || exit;
final class QuantityMultiplierRule implements PricingRule {
	public function mode(): string {
		return 'quantity';
	}
	public function calculate( float $unit_amount, float $base_price, int $quantity ): float {
		unset( $base_price );
		return $unit_amount * max( 1, $quantity );
	}
}
