<?php
/**
 * Validates pricing blobs before they are stored.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api\Sanitizer;
use Blakol\Configurator\Domain\PricingShape;
defined( 'ABSPATH' ) || exit;
final class PricingSanitizer {
	private const CORE_PRICING_MODES = [ 'none', 'flat', 'percentage' ];
	public const MIN_PERCENTAGE = -100.0;
	public function sanitize( array $pricing, string $field_type = '' ): array {
		return $this->sanitize_supported( $pricing, $field_type ) ?? [
			'mode'    => 'none',
			'amount'  => 0.0,
			'options' => [],
		];
	}
	public function sanitize_supported( array $pricing, string $field_type = '' ): ?array {
		$pricing = PricingShape::upgrade( $pricing, $field_type ) ?? [];
		$mode    = isset( $pricing['mode'] ) ? (string) $pricing['mode'] : 'none';
		if ( ! in_array( $mode, self::CORE_PRICING_MODES, true ) ) {
			$result = apply_filters( 'blakol_cfw_sanitize_pricing', false, $pricing, $field_type );
			return is_array( $result ) ? $result : null;
		}
		$base = [
			'mode'    => $mode,
			'amount'  => isset( $pricing['amount'] ) ? (float) $pricing['amount'] : 0.0,
			'options' => [],
		];
		if ( 'percentage' === $mode ) {
			$base['amount'] = max( self::MIN_PERCENTAGE, $base['amount'] );
		}
		if ( 'none' === $mode ) {
			$base['amount'] = 0.0;
		}
		return $base;
	}
}
