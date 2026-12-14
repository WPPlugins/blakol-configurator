<?php
/**
 * A fixed surcharge for a field.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Pricing\Rule;
defined( 'ABSPATH' ) || exit;
final class FlatFeeRule implements PricingRule {
	public function mode(): string {
		return 'flat';
	}
	public function calculate( float $unit_amount, float $base_price, int $quantity ): float {
		unset( $base_price, $quantity );
		return $unit_amount;
	}
}
