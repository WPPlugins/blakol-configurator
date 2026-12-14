<?php
/**
 * Upgrades a field's pricing blob to the current shape.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Domain;
defined( 'ABSPATH' ) || exit;
final class PricingShape {
	public static function upgrade( ?array $pricing, string $field_type ): ?array {
		if ( null === $pricing ) {
			return null;
		}
		if ( isset( $pricing['mode'] ) && 'quantity' === $pricing['mode'] ) {
			$pricing['mode'] = 'flat';
		}
		$filtered = apply_filters( 'blakol_cfw_pricing_shape', $pricing, $field_type );
		return is_array( $filtered ) ? $filtered : $pricing;
	}
}
